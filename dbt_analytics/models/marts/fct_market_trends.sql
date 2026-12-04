with filtered as (
    select observation_date, ticker, price
    from {{ ref('stg_stock_prices') }}
),

-- Precompute daily returns
returns as (
    select
        observation_date,
        ticker,
        price,
        (price - lag(price) over (partition by ticker order by observation_date))
        / nullif(lag(price) over (partition by ticker order by observation_date),0) as daily_change,

        (price - lag(price,21) over (partition by ticker order by observation_date))
        / nullif(lag(price,21) over (partition by ticker order by observation_date),0) as mom,

        (price - lag(price,252) over (partition by ticker order by observation_date))
        / nullif(lag(price,252) over (partition by ticker order by observation_date),0) as yoy,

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

-- Calculate 30-day volatility
final_metrics as (
    select
        observation_date,
        ticker,
        price,
        daily_change,
        mom,
        yoy,
        stddev_samp(daily_return) over (
            partition by ticker
            order by observation_date
            rows between 29 preceding and current row
        ) as vol_30d,
        mavg_50,
        mavg_200
    from returns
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