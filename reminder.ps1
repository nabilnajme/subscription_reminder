$ErrorActionPreference = "SilentlyContinue"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$dataFile = Join-Path $root "subscriptions.json"
$reminderDays = 2

if (-not (Test-Path $dataFile)) {
  exit 0
}

$subscriptions = Get-Content $dataFile -Raw | ConvertFrom-Json
$today = (Get-Date).Date
$dueSoon = @()

foreach ($subscription in $subscriptions) {
  $finalDate = ([datetime]$subscription.finalDate).Date
  $daysLeft = [int]($finalDate - $today).TotalDays

  if ($daysLeft -ge 0 -and $daysLeft -le $reminderDays) {
    $label = if ($daysLeft -eq 0) { "ends today" } elseif ($daysLeft -eq 1) { "ends tomorrow" } else { "ends in $daysLeft days" }
    $dueSoon += "$($subscription.name) $label"
  }
}

if ($dueSoon.Count -eq 0) {
  exit 0
}

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$notifyIcon = New-Object System.Windows.Forms.NotifyIcon
$notifyIcon.Icon = [System.Drawing.SystemIcons]::Information
$notifyIcon.BalloonTipTitle = "Subscription reminder"
$notifyIcon.BalloonTipText = ($dueSoon -join "`n")
$notifyIcon.Visible = $true
$notifyIcon.ShowBalloonTip(10000)

Start-Sleep -Seconds 12
$notifyIcon.Dispose()
