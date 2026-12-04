with filtered as (
    select observation_date, ticker, price
    from {{ ref('stg_stock_prices') }}
),

-- Every calendar day per ticker, carrying the last known price over
-- weekends and holidays, so we can look up "the price one month/year ago"
calendar as (
    select b.ticker, d as cal_date
    from (
        select ticker, min(observation_date) as first_date, max(observation_date) as last_date
        from filtered
        group by 1
    ) b
    cross join unnest(sequence(b.first_date, b.last_date, interval '1' day)) as t(d)
),

filled as (
    select
        c.ticker,
        c.cal_date,
        last_value(f.price) ignore nulls over (
            partition by c.ticker
            order by c.cal_date
            rows between unbounded preceding and current row
        ) as price
    from calendar c
    left join filtered f
        on f.ticker = c.ticker and f.observation_date = c.cal_date
),

-- Precompute daily returns
returns as (
    select
        observation_date,
        ticker,
        price,
        (price - lag(price) over (partition by ticker order by observation_date))
        / nullif(lag(price) over (partition by ticker order by observation_date),0) as daily_change,

        avg(price) over (
            partition by ticker
            order by observation_date
            rows between 49 preceding and current row
        ) as mavg_50,

        avg(price) over (
            partition by ticker
            order by observation_date
            rows between 199 preceding and current row
        ) as mavg_200,

        price / lag(price) over (partition by ticker order by observation_date) - 1 as daily_return
    from filtered
),

-- Calculate 30-day volatility; month and year changes by calendar date
final_metrics as (
    select
        r.observation_date,
        r.ticker,
        r.price,
        r.daily_change,
        (r.price - m.price) / nullif(m.price, 0) as mom,
        (r.price - y.price) / nullif(y.price, 0) as yoy,
        stddev_samp(r.daily_return) over (
            partition by r.ticker
            order by r.observation_date
            rows between 29 preceding and current row
        ) as vol_30d,
        r.mavg_50,
        r.mavg_200
    from returns r
    left join filled m
        on m.ticker = r.ticker and m.cal_date = date_add('month', -1, r.observation_date)
    left join filled y
        on y.ticker = r.ticker and y.cal_date = date_add('year', -1, r.observation_date)
),
-- Add is_latest, is_previous
final as (
    select
        *,
        observation_date = max(observation_date) over (partition by ticker) as is_latest,
        row_number() over (partition by ticker order by observation_date desc) = 2 as is_previous
    from final_metrics
)

select * from final