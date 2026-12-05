resource "random_id" "suffix" {
  byte_length = 4
}

resource "aws_s3_bucket" "data_lake" {
  bucket = "stockterrain-datalake-${random_id.suffix.hex}"
}

resource "aws_s3_bucket_notification" "bucket_notification" {
  bucket      = aws_s3_bucket.data_lake.id
  eventbridge = true
}
# Ticker list for the scraper (same file dbt uses as a seed)
resource "aws_s3_object" "tickers" {
  bucket = aws_s3_bucket.data_lake.id
  key    = "config/tickers.csv"
  source = "${path.module}/../dbt_analytics/seeds/tickers.csv"
  etag   = filemd5("${path.module}/../dbt_analytics/seeds/tickers.csv")
}

# Athena leaves a result file for every query; delete them after 7 days
resource "aws_s3_bucket_lifecycle_configuration" "data_lake" {
  bucket = aws_s3_bucket.data_lake.id

  rule {
    id     = "expire-athena-results"
    status = "Enabled"
    filter {
      prefix = "athena_results/"
    }
    expiration {
      days = 7
    }
  }
}
