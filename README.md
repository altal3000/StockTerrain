# StockTerrain – Market Analytics Platform
### Automated financial data pipeline and dashboard built with AWS, dbt, Terraform, and Next.js

## Project Description
This project implements an end-to-end cloud data pipeline for market analytics. Daily price data from the Yahoo Finance API is ingested via AWS Lambda, stored in Amazon S3, and cataloged with AWS Glue for querying in Amazon Athena.

Data transformations and financial metrics are built with dbt and executed via GitHub Actions, while AWS Step Functions orchestrate the workflow. dbt data checks run with every build, so bad data stops the run before it reaches the site. The processed datasets are exported to JSON and feed a custom Next.js dashboard, rebuilt and deployed to Vercel after each daily run. It covers price trends, returns, volatility, drawdowns, and moving averages across stock indices, stocks, commodities, cryptocurrencies, bonds, and currencies.

## Architecture Diagram
![Architecture Diagram](images/StockTerrain-diagram.png)  
*End-to-end pipeline from data ingestion to the dashboard.*

## Live Dashboard
Public dashboard built with Next.js, rebuilt with fresh data after every daily pipeline run and deployed on Vercel.  
🔗 **[stockterrain.vercel.app](https://stockterrain.vercel.app/)**

![Home page](images/StockTerrain-Site-Home.png)
*Home: key markets by category, cross-asset performance, and market events: upcoming ones and the results of past ones.*

<br>

![Category page](images/StockTerrain-Site-Category.png)
*Category page: monthly change, best and worst performers, and a performance and risk table.*

<br>

![Asset page](images/StockTerrain-Site-Asset.png)
*Asset page: price with moving averages, distance below peak, and daily changes.*

<br>

<img src="images/StockTerrain-Site-Phone.png" alt="Phone view" width="300">

*The layout adapts to phones.*

The site replaced earlier dashboards built with Evidence.dev (kept in the `evidence/` folder, no longer deployed) and Preset (Apache Superset).

## Key Metrics
- Daily, monthly, year-to-date, and yearly returns  
- 30-day rolling volatility  
- Drawdown (distance below the all-time peak) and 52-week range  
- 50-day and 200-day moving averages  
- Government bond yield curves (US, Germany, UK, Japan) and the US 2s10s spread  
- A calendar of scheduled market-moving events (central bank decisions, inflation, jobs, GDP), with the results of past events fetched daily from official sources

## Data Sources
Daily closing values, used for educational, non-commercial purposes.

| Data | Source |
|---|---|
| Stock indices, stocks, commodities, bond funds, exchange rates | Yahoo Finance (via the `yfinance` library) |
| Cryptocurrencies | Binance public market data |
| US Treasury yields (3M, 2Y, 5Y, 10Y, 30Y) | U.S. Department of the Treasury, Daily Treasury Par Yield Curve Rates (public domain) |
| Germany yields (2Y, 5Y, 10Y, 30Y) | Deutsche Bundesbank, term structure of interest rates on listed Federal securities |
| UK yields (2Y, 5Y, 10Y, 30Y) | Bank of England: 10Y from the Statistical Interactive Database (series IUDMNZC); 2Y, 5Y, 30Y from the nominal government liability curve files |
| Japan yields (2Y, 5Y, 10Y, 30Y) | Ministry of Finance Japan, JGB interest rates |

The US 2s10s spread is calculated in the pipeline (10-year minus 2-year Treasury yield).

Results of past calendar events, fetched once each event has happened:

| Events | Source |
|---|---|
| US rate decisions | Federal Reserve, FOMC statements |
| US inflation and jobs | U.S. Bureau of Labor Statistics, public data API |
| US GDP | U.S. Bureau of Economic Analysis, GDP news releases |
| Euro area rate decisions | European Central Bank Data Portal (deposit facility rate) |
| Euro area inflation and GDP | Eurostat |
| UK rate decisions | Bank of England, Statistical Interactive Database (Bank Rate) |
| UK inflation | Office for National Statistics |
| Japan rate decisions | Bank of Japan, monetary policy statements |
| Japan inflation | Statistics Bureau of Japan, via the e-Stat API |
| China inflation | National Bureau of Statistics of China, press releases |

This service uses API functions from e-Stat, however its contents are not guaranteed by government.

## Tools & Technologies
- **AWS**: Lambda, S3, Glue, Athena, Step Functions  
- **Terraform**: Infrastructure as code for AWS resources  
- **dbt**: Data transformations, modeling, and data quality tests  
- **GitHub Actions**: Runs dbt, exports the data, builds and deploys the site (AWS access via OIDC, no stored keys)  
- **Python**: Data ingestion via yfinance and public APIs; export of the dbt models to JSON; event results from official sources  
- **Next.js, Tailwind CSS, Recharts**: The public dashboard, a static site with charts  
- **Vercel**: Hosting for the dashboard  

## Author
Aleksej Talstou  
[LinkedIn](https://www.linkedin.com/in/aliaxey-talstou/) | [GitHub](https://github.com/altal3000)
