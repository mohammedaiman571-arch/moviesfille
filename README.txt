CINEVAULT FAMILY - Private movie sharing website
=================================================
Family and friends can create accounts, upload movies, and watch or download them.
Movies are stored on the computer that runs the server (no size limit except your disk).

START (Windows)
 1) Install Node.js (LTS) from https://nodejs.org  - one time only. No npm install needed.
 2) Extract this folder, double-click  start.bat   (Mac/Linux: run  sh start.sh )
 3) The black window shows:
      This computer    : http://localhost:3000
      Family / friends : http://192.168.x.x:3000     <- people on the same WiFi open this
      FAMILY INVITE CODE : a1b2c3
 4) Open the address in a browser. Click "Create account", enter a username, password and the
    invite code. The FIRST account becomes the Admin.
 5) Give the invite code only to people you trust. Admin can see / change it from the "Admin" button.

USING THE SITE
 - Upload : choose category, title, movie file(s) and an optional poster image.
 - Watch  : click a movie to play in the browser. Download : saves the file to your disk.
 - Delete : you can delete your own uploads; the Admin can delete anything.
 - Supported files: mp4, mkv, avi, mov, webm, m4v, wmv, flv, mpg, mpeg, ts
   (mkv / avi may not play inside the browser - use Download and open with VLC.)

IF SOMETHING DOES NOT WORK
 - Keep the black server window open. If you close it the site stops.
 - Always open http://localhost:3000 (do NOT double-click public/index.html).
 - Other people cannot connect? Allow Node.js in Windows Firewall and use the same WiFi.
 - Forgot admin password? Stop the server, delete  data/users.json  and  data/sessions.json,
   start again and create the Admin account again (movies are kept).

OPTIONAL SETTINGS (set before running, e.g.  set PORT=8080  in start.bat)
 PORT=3000   MAX_GB=20 (max size of one file)   MAX_TOTAL_GB=0 (0 = unlimited)   INVITE_CODE=mycode

FILES
 server.js        the server       public/index.html  the website
 data/            accounts, movie list (auto-created)   movies/   uploaded videos   posters/   poster images
 BACK UP the  data  and  movies  folders to keep everything safe.
