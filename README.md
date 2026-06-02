# Subscription Tracker

A small local app for tracking subscription final dates and getting Windows desktop reminders when a subscription is ending soon.

## Features

- Add subscriptions with name, final date, price, and notes
- Saves data locally in `subscriptions.json`
- Highlights subscriptions ending within 2 days
- Includes a Windows scheduled reminder script
- Dark and light theme toggle

## Run

Open PowerShell in the project folder and run:

```powershell
.\start-app.ps1
```

Then open:

```text
http://localhost:3000
```

## Install Daily Reminder

Run this once:

```powershell
.\install-reminder.ps1
```

The scheduled task checks your subscriptions every day at 09:00 and shows a desktop notification when one ends today, tomorrow, or in 2 days.

## Private Data

`subscriptions.json` is ignored by Git because it can contain personal data. Use `subscriptions.example.json` as the safe example file for GitHub.
