# Publishing to GitHub Wiki

GitHub stores repository **Wiki** pages in a separate Git repository at:

```text
https://github.com/<OWNER>/<REPO>.wiki.git
```

Because this `wiki/` folder already follows GitHub Wiki's exact format (including `Home.md` and `_Sidebar.md`), you can publish it to your live **Wiki** tab in under a minute.

## Steps

1. **Enable the Wiki tab on GitHub:**
   - Open your repo → **Settings** → **General** → **Features** → check **Wikis**.
   - Click the **Wiki** tab and create the initial placeholder **Home** page (GitHub requires one page to initialize the wiki repo).

2. **Push the `wiki/` folder to GitHub Wiki:**

```bash
git clone https://github.com/<OWNER>/<REPO>.wiki.git .tmp-wiki
cp wiki/*.md .tmp-wiki/
cd .tmp-wiki
git add .
git commit -m "Add Production Studio documentation wiki"
git push origin master
cd ..
rm -rf .tmp-wiki
```

*(If your wiki repo uses `main` instead of `master`, push to `origin main`.)*

3. **Done!** Refresh the **Wiki** tab on GitHub — your `Home`, navigation `_Sidebar`, and all linked guides will appear automatically.
