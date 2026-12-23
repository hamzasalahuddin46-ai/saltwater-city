# Saltwater City

Run it: `npm install`, then `npm start`, then open http://localhost:8080.
Friends on the same Wi-Fi can open http://YOUR-COMPUTER'S-IP:8080.

To put it on the internet with Render: put this folder in a GitHub repository, then in Render choose New > Blueprint and pick that repository. `render.yaml` holds the settings. Any other host that runs Node and supports WebSockets works too: build `npm ci`, start `npm start`.
Run a single instance: servers and codes live in that one process's memory.

`public/data.js` holds every car, driver, job, track and challenge.
