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
        -- yearly volatility: crypto trades 365 days a year, other assets ~252
        stddev_samp(r.daily_return) over (
            partition by r.ticker
            order by r.observation_date
            rows between 29 preceding and current row
        ) * sqrt(case when r.ticker in ('BTC', 'ETH', 'Solana') then 365 else 252 end) as vol_30d,

        -- year to date: vs last price of the previous year
        (r.price - ytd.price) / nullif(ytd.price, 0) as ytd,

        -- drawdown: how far below the highest price so far
        r.price / max(r.price) over (
            partition by r.ticker
            order by r.observation_date
            rows between unbounded preceding and current row
        ) - 1 as drawdown,

        -- 52-week high and low (past 365 calendar days)
        max(r.price) over (
            partition by r.ticker
            order by r.observation_date
            range between interval '364' day preceding and current row
        ) as high_52w,
        min(r.price) over (
            partition by r.ticker
            order by r.observation_date
            range between interval '364' day preceding and current row
        ) as low_52w,
        r.mavg_50,
        r.mavg_200
    from returns r
    left join filled m
        on m.ticker = r.ticker and m.cal_date = date_add('month', -1, r.observation_date)
    left join filled y
        on y.ticker = r.ticker and y.cal_date = date_add('year', -1, r.observation_date)
    left join filled ytd
        on ytd.ticker = r.ticker and ytd.cal_date = date_add('day', -1, date_trunc('year', r.observation_date))
),

with_distance as (
    select
        *,
        price / nullif(high_52w, 0) - 1 as pct_from_high_52w,
        price / nullif(low_52w, 0) - 1 as pct_from_low_52w
    from final_metrics
),
-- Add is_latest, is_previous
final as (
    select
        *,
        observation_date = max(observation_date) over (partition by ticker) as is_latest,
        row_number() over (partition by ticker order by observation_date desc) = 2 as is_previous
    from with_distance
)

select * from final