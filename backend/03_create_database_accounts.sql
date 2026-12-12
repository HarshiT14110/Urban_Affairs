-- Step 1: Create the Urban Affairs application account

CREATE USER 'urban_affairs_app'@'127.0.0.1'
IDENTIFIED BY RANDOM PASSWORD;

-- Replace the exposed application account password
ALTER USER 'urban_affairs_app'@'127.0.0.1'
IDENTIFIED BY RANDOM PASSWORD;

-- Step 2: Create the Django migration account

CREATE USER 'urban_affairs_migrator'@'127.0.0.1'
IDENTIFIED BY RANDOM PASSWORD;

-- Step 3: Application account permissions

GRANT SELECT, INSERT, UPDATE, DELETE
ON `urban\_affairs\_dev`.*
TO 'urban_affairs_app'@'127.0.0.1';

-- Step 4: Migration account permissions

GRANT ALL PRIVILEGES
ON `urban\_affairs\_dev`.*
TO 'urban_affairs_migrator'@'127.0.0.1';