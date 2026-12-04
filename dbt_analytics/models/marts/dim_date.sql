-- One row per calendar day, covering the full range of the data
with bounds as (
    select min(observation_date) as first_date, max(observation_date) as last_date
    from {{ ref('fct_market_trends') }}
),

date_series as (
    select cast(d as date) as observation_date
    from bounds
    cross join unnest(sequence(first_date, last_date, interval '1' day)) as t(d)
)

select
    observation_date,
    year(observation_date) as year,
    month(observation_date) as month_num,
    format_datetime(observation_date, 'MMMM') as month_name,
    'Q' || cast(quarter(observation_date) as varchar) as quarter,
    case when day_of_week(observation_date) in (6, 7) then 'Weekend' else 'Weekday' end as day_type
from date_series
