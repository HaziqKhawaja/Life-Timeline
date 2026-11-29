# Connecting the Google Doc

Without these settings the app shows mock data (with a "mock data" badge).

1. Go to https://console.cloud.google.com and create a project (project picker at the top, then New Project).
2. In that project, open **APIs & Services > Library**, search for **Google Docs API** and click **Enable**.
3. Open **IAM & Admin > Service Accounts > Create service account**. Give it any name (e.g. `life-timeline`) and click Done. No roles are needed.
4. Click the new service account, open the **Keys** tab, then **Add key > Create new key > JSON**. A `.json` file downloads. Keep it private and never commit it.
5. Open the JSON file. You need two values: `client_email` and `private_key`.
6. Open your Google Doc, click **Share**, paste the `client_email` address and give it **Viewer** access.
7. Copy the doc ID: in `https://docs.google.com/document/d/THIS_PART/edit` it is the long string between `/d/` and `/edit`. (The full URL also works.)
8. Create `.env.local` in the project root:

   ```
   GOOGLE_SERVICE_ACCOUNT_EMAIL=life-timeline@your-project.iam.gserviceaccount.com
   GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIE...\n-----END PRIVATE KEY-----\n"
   GOOGLE_DOC_ID=1AbCdEfGhIjKlMnOpQrStUvWxYz
   ```

   Keep the key in double quotes on a single line, copied exactly from the JSON (the `\n` sequences stay as the two characters `\` and `n`).
9. In Vercel: **Project > Settings > Environment Variables**. Add the same three variables. Paste the key value as-is (the `\n` form); quotes are not needed. Redeploy afterwards.
10. Restart `npm run dev`. If you see a 403 or 404 error, the doc is not shared with the service account email as Viewer, or the doc ID is wrong.

Data is cached for about an hour. See `.env.example` for the other variables (`APP_PASSWORD`, `AUTH_SECRET`, `TIMEZONE`).

## Images

Images in a table row show as thumbnails in the entry's details, and a camera icon marks the day on the calendar.

- **Images pasted into the doc** work with the setup above. Nothing else is needed.
- **Links to images in Google Drive** (a pasted share link, a hyperlink, or a Drive file chip) need two more steps:
  1. In the Cloud project, open **APIs & Services > Library**, search for **Google Drive API** and click **Enable**.
  2. Give the service account access to the files. The easiest way is to put the photos in one Drive folder and share that folder with the `client_email` address as **Viewer**; everything added to it later is covered. Sharing a single file with the service account, or setting it to "Anyone with the link", also works.

  If a Drive image doesn't show up, the server log prints a `Drive file …: HTTP 403/404` line explaining why.
