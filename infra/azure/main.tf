terraform {
  required_version = ">= 1.10, < 2.0"
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.57.0"
    }
  }
}

provider "azurerm" {
  features {}
  subscription_id = var.subscription_id
}

data "azurerm_client_config" "current" {}

variable "subscription_id" {
  type = string
}
variable "name" {
  type        = string
  description = "Globally unique lowercase prefix, 5–15 alphanumeric characters, starting with a letter."
  validation {
    condition     = can(regex("^[a-z][a-z0-9]{4,14}$", var.name))
    error_message = "Use 5–15 lowercase alphanumeric characters starting with a letter."
  }
}
variable "location" {
  type    = string
  default = "eastus"
}
variable "image_digest" {
  type        = string
  default     = null
  description = "Null creates only the foundation; set sha256 digest of an already published image to create the app."
  validation {
    condition     = var.image_digest == null ? true : can(regex("^sha256:[a-f0-9]{64}$", var.image_digest))
    error_message = "Use an immutable sha256 image digest."
  }
}
variable "allowed_ipv4_cidrs" {
  type        = set(string)
  default     = []
  description = "Explicit trusted public IPv4 CIDRs for application ingress."
  validation {
    condition     = alltrue([for cidr in var.allowed_ipv4_cidrs : can(cidrnetmask(cidr)) && can(regex("/(2[4-9]|3[0-2])$", cidr))])
    error_message = "Use narrowly scoped IPv4 CIDRs (/24 through /32)."
  }
}
variable "enable_redis" {
  type    = bool
  default = false
}
variable "secret_admin_object_id" {
  type        = string
  description = "Object ID of a trusted operator who will populate Key Vault secrets out of band."
}
resource "azurerm_resource_group" "main" {
  name     = "${var.name}-rg"
  location = var.location
  tags     = { project = "marketpulse", purpose = "portfolio" }
}
resource "azurerm_virtual_network" "main" {
  name                = "${var.name}-vnet"
  resource_group_name = azurerm_resource_group.main.name
  location            = var.location
  address_space       = ["10.42.0.0/16"]
}
resource "azurerm_subnet" "apps" {
  name                 = "container-apps"
  resource_group_name  = azurerm_resource_group.main.name
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = ["10.42.0.0/23"]
  delegation {
    name = "container-apps"
    service_delegation {
      name    = "Microsoft.App/environments"
      actions = ["Microsoft.Network/virtualNetworks/subnets/join/action"]
    }
  }
}
resource "azurerm_subnet" "data" {
  name                 = "private-endpoints"
  resource_group_name  = azurerm_resource_group.main.name
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = ["10.42.2.0/24"]
}
resource "azurerm_container_registry" "main" {
  name                = "${var.name}acr"
  resource_group_name = azurerm_resource_group.main.name
  location            = var.location
  sku                 = "Basic"
  admin_enabled       = false
}
resource "azurerm_log_analytics_workspace" "main" {
  name                = "${var.name}-logs"
  resource_group_name = azurerm_resource_group.main.name
  location            = var.location
  sku                 = "PerGB2018"
  retention_in_days   = 30
  daily_quota_gb      = 1
}
resource "azurerm_container_app_environment" "main" {
  name                       = "${var.name}-env"
  resource_group_name        = azurerm_resource_group.main.name
  location                   = var.location
  log_analytics_workspace_id = azurerm_log_analytics_workspace.main.id
  infrastructure_subnet_id   = azurerm_subnet.apps.id
  workload_profile {
    name                  = "Consumption"
    workload_profile_type = "Consumption"
  }
}
resource "azurerm_user_assigned_identity" "app" {
  name                = "${var.name}-identity"
  resource_group_name = azurerm_resource_group.main.name
  location            = var.location
}
resource "azurerm_key_vault" "main" {
  name                       = "${var.name}-kv"
  resource_group_name        = azurerm_resource_group.main.name
  location                   = var.location
  tenant_id                  = data.azurerm_client_config.current.tenant_id
  sku_name                   = "standard"
  enable_rbac_authorization  = true
  soft_delete_retention_days = 7
  purge_protection_enabled   = true
}
resource "azurerm_role_assignment" "pull" {
  scope                = azurerm_container_registry.main.id
  role_definition_name = "AcrPull"
  principal_id         = azurerm_user_assigned_identity.app.principal_id
}
resource "azurerm_role_assignment" "secret_reader" {
  scope                = azurerm_key_vault.main.id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_user_assigned_identity.app.principal_id
}
resource "azurerm_role_assignment" "secret_admin" {
  scope                = azurerm_key_vault.main.id
  role_definition_name = "Key Vault Secrets Officer"
  principal_id         = var.secret_admin_object_id
}
locals {
  app_name = "${var.name}-app"
  origin   = "https://${local.app_name}.${azurerm_container_app_environment.main.default_domain}"
  secrets = merge({
    AUTH_SESSION_SECRET = "session-secret"
    AUTH_VIEWER_KEY     = "viewer-key"
    AUTH_BIDDER_KEY     = "bidder-key"
    AUTH_OPERATOR_KEY   = "operator-key"
    DATABASE_URL        = "database-url"
  }, var.enable_redis ? { REDIS_URL = "redis-url" } : {})
  app_env = {
    HOST                      = "0.0.0.0"
    PORT                      = "4174"
    AUTH_MODE                 = "required"
    AUTH_ORIGIN               = local.origin
    AUTH_COOKIE_SECURE        = "1"
    SIMULATE_BIDS             = "0"
    AUTH_SESSION_TTL_SECONDS  = "900"
  }
}
resource "azurerm_container_app" "main" {
  count                        = var.image_digest == null ? 0 : 1
  name                         = local.app_name
  resource_group_name          = azurerm_resource_group.main.name
  container_app_environment_id = azurerm_container_app_environment.main.id
  revision_mode                = "Single"
  workload_profile_name        = "Consumption"

  lifecycle {
    precondition {
      condition     = length(var.allowed_ipv4_cidrs) > 0
      error_message = "A deployed application requires at least one trusted ingress CIDR."
    }
  }

  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.app.id]
  }
  registry {
    server   = azurerm_container_registry.main.login_server
    identity = azurerm_user_assigned_identity.app.id
  }
  dynamic "secret" {
    for_each = local.secrets
    content {
      name                = secret.value
      identity            = azurerm_user_assigned_identity.app.id
      key_vault_secret_id = "${azurerm_key_vault.main.vault_uri}secrets/${secret.value}"
    }
  }
  template {
    min_replicas = 1
    max_replicas = 1
    container {
      name   = "marketpulse"
      image  = "${azurerm_container_registry.main.login_server}/marketpulse@${var.image_digest}"
      cpu    = 0.5
      memory = "1Gi"
      dynamic "env" {
        for_each = local.app_env
        content {
          name  = env.key
          value = env.value
        }
      }
      dynamic "env" {
        for_each = local.secrets
        content {
          name        = env.key
          secret_name = env.value
        }
      }
      startup_probe {
        transport               = "HTTP"
        port                    = 4174
        path                    = "/health/live"
        interval_seconds        = 5
        failure_count_threshold = 30
      }
      liveness_probe {
        transport = "HTTP"
        port      = 4174
        path      = "/health/live"
      }
      readiness_probe {
        transport = "HTTP"
        port      = 4174
        path      = "/health/ready"
      }
    }
  }
  ingress {
    external_enabled           = true
    target_port                = 4174
    transport                  = "auto"
    allow_insecure_connections = false
    dynamic "ip_security_restriction" {
      for_each = var.allowed_ipv4_cidrs
      content {
        name             = "trusted-${replace(replace(ip_security_restriction.value, ".", "-"), "/", "-")}"
        action           = "Allow"
        ip_address_range = ip_security_restriction.value
      }
    }
    traffic_weight {
      latest_revision = true
      percentage      = 100
    }
  }

  depends_on = [azurerm_role_assignment.pull, azurerm_role_assignment.secret_reader]
}
output "registry_name" {
  value = azurerm_container_registry.main.name
}
output "vault_name" {
  value = azurerm_key_vault.main.name
}
output "vnet_id" {
  value = azurerm_virtual_network.main.id
}
output "private_endpoint_subnet_id" {
  value = azurerm_subnet.data.id
}
output "app_url" {
  value = var.image_digest == null ? null : local.origin
}
