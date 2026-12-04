# 1. LAMBDA ROLE
resource "aws_iam_role" "lambda_scraper_role" {
  name = "market_scraper_lambda_role_v2"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action = "sts:AssumeRole", Effect = "Allow", Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy_attachment" "lambda_logs" {
  role       = aws_iam_role.lambda_scraper_role.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_iam_role_policy" "lambda_s3_write" {
  name = "lambda_s3_write_policy"
  role = aws_iam_role.lambda_scraper_role.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action   = ["s3:PutObject"]
      Effect   = "Allow"
      Resource = "${aws_s3_bucket.data_lake.arn}/raw/*"
    }]
  })
}

# 2. GLUE ROLE
resource "aws_iam_role" "glue_crawler_role" {
  name = "market_crawler_glue_role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action = "sts:AssumeRole", Effect = "Allow", Principal = { Service = "glue.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy_attachment" "glue_service" {
  role       = aws_iam_role.glue_crawler_role.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSGlueServiceRole"
}

resource "aws_iam_role_policy" "glue_s3_read" {
  name = "glue_s3_read_policy"
  role = aws_iam_role.glue_crawler_role.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action   = ["s3:GetObject", "s3:ListBucket"]
      Effect   = "Allow"
      Resource = ["${aws_s3_bucket.data_lake.arn}", "${aws_s3_bucket.data_lake.arn}/*"]
    }]
  })
}

# 3. ATHENA/DBT ROLE
resource "aws_iam_role" "athena_dbt_role" {
  name = "market_analyst_athena_role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        # 1. Allow Athena service to use it
        Action = "sts:AssumeRole",
        Effect = "Allow",
        Principal = { Service = "athena.amazonaws.com" }
      },
      {
        # 2. Allow GitHub Actions to use it (OIDC)
        Action = "sts:AssumeRoleWithWebIdentity",
        Effect = "Allow",
        Principal = { Federated = aws_iam_openid_connect_provider.github.arn }
        # Only workflows from the main branch of this repo
        Condition = {
          StringEquals = {
            "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
            "token.actions.githubusercontent.com:sub" = "repo:altal3000/StockTerrain:ref:refs/heads/main"
          }
        }
      }
    ]
  })
}

# OIDC
resource "aws_iam_openid_connect_provider" "github" {
  url             = "https://token.actions.githubusercontent.com"
  client_id_list  = ["sts.amazonaws.com"]
  # GitHub's OIDC certificate
  thumbprint_list = ["6938fd4d98bab03faadb97b34396831e3780aea1"]
}

resource "aws_iam_role_policy" "athena_dbt_permissions" {
  name = "athena_dbt_policy"
  role = aws_iam_role.athena_dbt_role.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action   = ["athena:*"]
        Effect   = "Allow"
        Resource = ["*"]
      },
      {
        # Read raw data, write dbt tables and Athena results
        Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:ListBucket", "s3:GetBucketLocation"]
        Effect   = "Allow"
        Resource = [aws_s3_bucket.data_lake.arn, "${aws_s3_bucket.data_lake.arn}/*"]
      },
      {
        # dbt creates and replaces tables in the Glue catalog
        Action = ["glue:*"]
        Effect = "Allow"
        Resource = [
          "arn:aws:glue:eu-central-1:${data.aws_caller_identity.current.account_id}:catalog",
          "arn:aws:glue:eu-central-1:${data.aws_caller_identity.current.account_id}:database/*",
          "arn:aws:glue:eu-central-1:${data.aws_caller_identity.current.account_id}:table/*",
          "arn:aws:glue:eu-central-1:${data.aws_caller_identity.current.account_id}:tableVersion/*"
        ]
      }
    ]
  })
}

output "dbt_role_arn" {
  value = aws_iam_role.athena_dbt_role.arn
}

data "aws_caller_identity" "current" {}