# Tags of backups taken more than 28 days ago, so none lasts 30.
.[] | .tagName | select(startswith("backup-"))
  | select((strptime("backup-%Y-%m-%d-%H%M") | mktime) < now - 28*86400)
