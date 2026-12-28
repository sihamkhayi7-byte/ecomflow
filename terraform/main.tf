terraform {
  required_version = ">= 1.10"
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = "~> 4.0" }
  }
  backend "azurerm" {
    resource_group_name = "rg-ecomflow-state"
    container_name      = "tfstate"
    key                 = "emsi.tfstate"
  }
}
provider "azurerm" {
  features {}
}
variable "location" { type = string }
variable "admin_cidr" {
  type = string
  validation {
    condition     = can(cidrnetmask(var.admin_cidr)) && endswith(var.admin_cidr, "/32")
    error_message = "Indiquer une adresse IPv4 administrateur en /32."
  }
}
variable "vm_size" { default = "Standard_B2as_v2" }
variable "public_key_path" { default = "~/.ssh/id_rsa.pub" }
resource "azurerm_resource_group" "this" {
  name     = "rg-ecomflow-emsi"
  location = var.location
}
module "network" {
  source     = "./modules/network"
  location   = azurerm_resource_group.this.location
  rg         = azurerm_resource_group.this.name
  admin_cidr = var.admin_cidr
}
module "vm" {
  source     = "./modules/vm"
  location   = azurerm_resource_group.this.location
  rg         = azurerm_resource_group.this.name
  subnet_id  = module.network.subnet_id
  public_key = file(pathexpand(var.public_key_path))
  size       = var.vm_size
  depends_on = [module.network]
}
output "public_ip" { value = module.vm.public_ip }
