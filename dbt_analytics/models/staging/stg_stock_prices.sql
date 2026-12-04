with source as (
    select * from {{ source('raw_stock_data', 'raw') }}
),

-- One row per date: the history file and daily files can overlap,
-- so merge duplicates and keep any non-null value per column
renamed as (
    select
        cast(date as date) as observation_date,
        max("btc-usd") as btc_usd,
        max("eth-usd") as eth_usd,
        max("gc=f") as gold,
        max("hg=f") as copper,
        max("si=f") as silver,
        max("sol-usd") as solana,
        max("^ftse") as ftse_100,
        max("^gspc") as sp_500,
        max("^ndx") as nasdaq_100
    from source
    group by 1
)

select * from renamed
