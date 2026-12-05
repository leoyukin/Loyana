# Run on the laptop (admin terminal) from the repo root
git pull
Push-Location server
npm install
npm run migrate
Pop-Location
Push-Location client
npm install
npm run build
Pop-Location
docker compose -f mediamtx/docker-compose.yml up -d
nssm restart Loyana