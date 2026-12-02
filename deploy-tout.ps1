# Publie BGTeam ET toutes les plateformes (copies indépendantes) avec la même version du programme.
# Chaque plateforme = un dossier plateformes\<worker>\ contenant son config.js (sa propre base Supabase).
$ErrorActionPreference = "Stop"
& (Join-Path $PSScriptRoot "deploy-cloudflare.ps1")
Get-ChildItem (Join-Path $PSScriptRoot "plateformes") -Directory | ForEach-Object {
  & (Join-Path $PSScriptRoot "deploy-cloudflare.ps1") -Worker $_.Name -Config (Join-Path $_.FullName "config.js")
}
