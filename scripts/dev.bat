@echo off
start "POS Backend" cmd /k "yarn workspace @restaurant-pos/backend dev"
start "POS Web" cmd /k "yarn workspace @restaurant-pos/web dev"
echo Started backend (4000) and web (3000).
