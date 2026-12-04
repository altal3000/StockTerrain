# 1. The Catalog
resource "aws_glue_catalog_database" "stock_db" {
  name = "stockterrain_db"
}

# 2. The Crawler
resource "aws_glue_crawler" "market_data_crawler" {
  database_name = aws_glue_catalog_database.stock_db.name
  name          = "market_data_crawler"
  role          = aws_iam_role.glue_crawler_role.arn

  s3_target {
    path = "s3://${aws_s3_bucket.data_lake.bucket}/raw/"
  }

  # No schedule block to 'Run' in the console in case of changes
}
# 3. Prices table: one row per date and ticker (s3://<bucket>/prices/)
resource "aws_glue_catalog_table" "prices" {
  name          = "prices"
  database_name = aws_glue_catalog_database.stock_db.name
  table_type    = "EXTERNAL_TABLE"

  parameters = {
    "classification"         = "csv"
    "skip.header.line.count" = "1"
  }

  storage_descriptor {
    location      = "s3://${aws_s3_bucket.data_lake.bucket}/prices/"
    input_format  = "org.apache.hadoop.mapred.TextInputFormat"
    output_format = "org.apache.hadoop.hive.ql.io.HiveIgnoreKeyTextOutputFormat"

    ser_de_info {
      serialization_library = "org.apache.hadoop.hive.serde2.lazy.LazySimpleSerDe"
      parameters            = { "field.delim" = "," }
    }

    columns {
      name = "price_date"
      type = "date"
    }
    columns {
      name = "ticker"
      type = "string"
    }
    columns {
      name = "price"
      type = "double"
    }
    columns {
      name = "source"
      type = "string"
    }
  }
}
