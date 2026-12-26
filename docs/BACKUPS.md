# Backups

Every night a private repository exports the live database and uploaded files,
restores them into a throwaway Supabase to prove they work, encrypts them and
keeps them as a release. Copies are deleted within 30 days. Free.

The scripts are in `backup/`, the job is `.github/workflows/backup.yml`.

**You can lose up to a day of changes.** That is the price of free.

## Set it up once

Do steps 5 and 6 only once the privacy page on the live site mentions the nightly
backup: it must say backups exist before they do.

1. **Make a key**, on your own computer (`brew install age`, or see
   <https://github.com/FiloSottile/age#installation>):

   ```sh
   age-keygen -o knotwork-backup-key.txt
   ```

   Keep that file in your password manager, and a second copy offline. **Lose
   it and every backup is unreadable. It never goes to GitHub.** The line
   starting `age1…` is the public half; it can only lock.

2. **Make a private repository**, for example `knotwork-backups`, with a README.

3. In the **live** Supabase project, under Database → Settings, switch on
   **Enforce SSL on incoming connections**, so the export can only travel
   encrypted.

4. In the private repository, under Settings → Secrets and variables → Actions, add three secrets
   from the **live** Supabase project:

   | Secret | Value |
   | --- | --- |
   | `DB_URL` | Connect → Session pooler string, with the database password in it. The same value as `DB_URL` in this repository's `live-database` environment: if you reset the password, update it there too. It is a web address: an `@` in the password is fine, but write `#` as `%23`, `/` as `%2F` and `?` as `%3F` |
   | `SUPABASE_URL` | `https://<ref>.supabase.co` |
   | `SUPABASE_SERVICE_ROLE_KEY` | Settings → API keys → Legacy API keys, `service_role` (starts `eyJ`) |

5. Add the file `.github/workflows/nightly.yml`, with your `age1…` line:

   ```yaml
   name: Nightly backup
   on:
     schedule:
       - cron: "41 2 * * *"
     workflow_dispatch:
   permissions:
     contents: write
   jobs:
     backup:
       uses: JFrusher/Knotwork/.github/workflows/backup.yml@production
       with:
         age_recipient: age1...
         # Optional: your ntfy.sh channel, for phone alerts.
         ntfy_topic: your-channel-name
       secrets:
         DB_URL: ${{ secrets.DB_URL }}
         SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
         SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}
   ```

6. Actions → Nightly backup → **Run workflow**. A release called `backup-…`
   should appear. Then open it with your key, which proves the key is the right one:

   ```sh
   age -d -i knotwork-backup-key.txt backup-….tar.gz.age | tar -tz
   ```

A failed night emails you, and alerts your phone if you gave `ntfy_topic`. Fix it soon: old copies are still deleted on time, so
after 28 failed nights there are none. Cleanup only runs when the workflow
does: if you ever switch it off, delete the releases yourself.

## Restore

Restore into a **new** Supabase project, never over the old one.

1. From a checkout of the `production` branch, create the tables:

   ```sh
   npx supabase@3.8.0 db push --remote="$DB_URL" --yes
   ```

2. Open a copy and load it, with the new project's three values:

   ```sh
   mkdir restore
   age -d -i knotwork-backup-key.txt backup-….tar.gz.age | tar -xz -C restore
   DB_URL=… SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… backup/restore.sh restore
   ```

   It loads everything or nothing, then counts every row and compares every
   file. If a file upload fails after the data loaded, start again with another
   new project.

3. Delete the `restore` folder. It holds everyone's data in the clear.
4. Before the site points here, delete the calendar links, or one a planner
   had stopped would work again. Planners make a new one:

   ```sh
   psql "$DB_URL" -c 'delete from public.planner_calendar'
   ```

5. Set the new project up as in [`SELF-HOSTING.md`](SELF-HOSTING.md) (sign-in
   providers, passkey settings), then point Vercel at it. Keep Vercel's other
   variables: the connected Gmail and Outlook keys only open with them.
6. Everyone signs in again. Run the retention sweep (Vercel → Cron Jobs) so
   anything that has expired since the copy goes.
7. **Put the date of the copy on the privacy page, and email it to everyone who
   gave an address.** Anything deleted after it has come back and needs
   deleting again.

## If the key or a secret leaks

Treat it as in [`BREACH-RESPONSE.md`](BREACH-RESPONSE.md). Delete every release,
make a new key, update `age_recipient`, rotate the service role key and the
database password, and run the workflow again.
