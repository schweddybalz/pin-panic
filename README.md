# Pin Panic 📍

A Jackbox-style geography party game inspired by MapTap. The TV shows a place, everyone drops a pin on a map on their phone, and the TV reveals every pin with a line to the real spot. Closer guesses score more.

## Run it on the Synology (Container Manager)

1. Copy this folder to `/volume1/docker/pin-panic`.
2. Container Manager → **Project** → **Create** → name it `pin-panic`, set the path to `/volume1/docker/pin-panic`, and choose the existing `docker-compose.yml`. Build and start it.
3. TV/iPad: open `http://<NAS-IP>:8087/host`
4. Phones: scan the QR code on the TV, or go to `http://<NAS-IP>:8087/`

Port 8087 is set in `docker-compose.yml` (Music Bingo uses 8086). Maps and fonts load from the internet (Esri map tiles, Google Fonts), so the NAS doesn't need any downloads, but the devices need internet access.

From SSH instead: `cd /volume1/docker/pin-panic && sudo docker compose up -d --build`

## How a game works

- **Lobby:** players join with a name and an emoji. The first player to join is the **VIP**, who can start the game and advance rounds from their phone, so you don't need to touch the TV. You can click a player tile on the TV to remove that player.
- **Settings (on the TV):** categories (World Cities, Around the USA, Landmarks & Wonders, History & Mysteries), number of rounds, timer, difficulty, miles/km, and auto-advance.
- **Rounds:** a round ends when the timer runs out or 1 second after everyone has locked in.
- **Scoring:** up to 100 points per round based on distance. USA rounds are scored more tightly. The closest pin gets a +10 bonus. The **final round counts double**.
- **Reveal:** pins drop from farthest to closest, then the ⭐ answer, a fun fact and the standings. Phones show their own result after the TV reveal finishes, so nobody spoils it.
- **Awards** at the end: 🎯 Sharpshooter, 👑 Bullseye Boss, ⚡ Quick Draw, 🧳 Lost Tourist.
- **TV keyboard:** Space, Enter or → starts the game or advances it. Controls in the top-right corner: skip timer, end game, back to lobby, sound, fullscreen.

Players who refresh or lose wifi rejoin automatically, because the phone remembers who they are.

## Islands, lakes and rivers

Some places have a real shape in `shapes.js` (from Natural Earth, which is public domain): the Galápagos, Easter Island, Socotra, Tristan da Cunha, Bora Bora, the Dead Sea, Salar de Uyuni, and 39 rivers in the **Rivers** category. A pin anywhere on the islands or the lake scores as a bullseye. Otherwise, distance is measured to the nearest shore or the nearest point on the river. On the TV reveal, the shape is drawn in gold.

If time runs out before a player locks in, the pin they last dropped is used.

## Adding places

Edit `places.js`. Each line is `[category, difficulty 1-3, prompt, lat, lng, fun fact]`. Restart the container to load the changes. Questions don't repeat until the pool runs out.