# My 2027 Second Brain (standalone)

A private planner, vision board, habit and mood tracker, and diary. It is a static website that you host on GitHub Pages, and it keeps your data in **your own Firebase project**, so it syncs between your phone and laptop and opens offline.

**Nothing personal is in these files.** Your goals, pictures, diary and moods are stored only in your Firebase space, behind your sign-in. The repository can be public.

You will do five things, about 20 minutes in total.

## 1. Create the Firebase project (free)

1. Go to https://console.firebase.google.com and choose **Add project**. Name it anything. You can turn Google Analytics off.
2. **Build, Authentication, Get started, Sign-in method.** Switch on **Google** and choose your email as the support email.
3. **Build, Firestore Database, Create database.** Choose **production mode** and the region closest to you. You cannot change the region later.
4. In Firestore open the **Rules** tab. Replace everything with the contents of `firestore.rules` from this folder, then press **Publish**. This lets anyone with a Google account sign up, and each person can only ever see their own data.

## 2. Connect this site to your project

1. In Firebase, open **Project settings** (the gear), then **Your apps**, then add a **Web app** (the `</>` icon). Skip "Firebase Hosting".
2. Copy the `firebaseConfig` values it shows.
3. Open `firebase-config.js` in this folder and paste each value in place of the `PASTE_...` text. These values are not secrets. They only say which project to use. The rules and your sign-in are what protect your data.

## 3. Put it on GitHub Pages

1. Create a new repository on GitHub. Free accounts need it to be public, which is fine.
2. Upload **every file in this folder** to the repository root, including the hidden file `.nojekyll` and the folders `fonts`, `icons` and `img`. On the website you can drag the folder contents in. Keep the file names as they are.
3. In the repository: **Settings, Pages, Build and deployment**. Set Source to **Deploy from a branch**, branch `main`, folder `/ (root)`, and Save.
4. After a minute the site is live at `https://YOUR-USERNAME.github.io/YOUR-REPO/`.

## 4. Allow the site to sign in

In Firebase: **Authentication, Settings, Authorized domains, Add domain**. Add `YOUR-USERNAME.github.io` (just the host, no path).

## 5. Open it and bring your data over

1. Open your site and choose **Continue with Google**.
2. In the Claude version of the app: **Menu, Settings, Download backup**. Then in this site: **Restore from backup**. Your goals, tasks, habits, pictures, diary and settings come across as they were.
3. Install it like an app:
   - **iPhone or iPad (Safari):** Share, then **Add to Home Screen**.
   - **Android (Chrome):** menu, then **Install app**.
   - **Laptop (Chrome or Edge):** the install icon at the right of the address bar, or Settings in the app.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| "One more step" | `firebase-config.js` still has the `PASTE_` values. Fill it in and commit. |
| "This site's address is not authorised" | Add `YOUR-USERNAME.github.io` under Authorized domains (step 4). |
| "This account can't open the data" | The rules are not published yet (step 4 of Firebase setup). |
| Google sign-in does not open on an iPhone home-screen app | In Firebase, switch on **Email/Password** sign-in, add yourself under **Authentication, Users, Add user**, and sign in with email. The app sends one verification email the first time. |
| An old version after an update | Close the app fully and open it again. The new files load on the second open. |

## Privacy, plainly

- Your data is stored in Google's Firestore, encrypted at rest, under `users/<your id>/`. The rules allow each signed-in person to read and write only their own space. As the project owner you can technically view everyone's data in the Firebase console, so tell friends that. Free quota is shared by all users. Google runs the service and can technically access its infrastructure, as with any cloud provider.
- The picture file names in `img/` are generic scene pictures included with the app. They contain no text about you.
- There is no AI feature on this site, and nothing is sent anywhere except to your Firebase project and Google sign-in.
- Keep your repository free of personal files. Do not add your backup file to it.

## Updating

When there is a new version, replace every file **except** `firebase-config.js`, then commit.

## Free limits

The free Firebase plan allows far more than one person uses: 1 GB of storage, 50,000 reads and 20,000 writes a day.

Replace every file in the site folder except `firebase-config.js`. Your data lives in Firebase, not in these files, so updates never touch it. Open apps download the update in the background and show a "New version is ready" bar with a Refresh button.

## Friends

Share the site address. Each friend signs in with their own Google account and starts with a fresh, empty app. Their name defaults to "bbg" and can be changed in Settings.
