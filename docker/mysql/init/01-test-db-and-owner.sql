-- Local MySQL (PP1.14-Y2, D-651): the test database, and an owner like a Yegara cPanel user:
-- every privilege on its own databases, nothing server-wide (no SUPER). Locally it may also
-- create the app user and grant it rights (db:roles); on Yegara cPanel does that by hand.
CREATE DATABASE IF NOT EXISTS ayoungvest_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
GRANT ALL PRIVILEGES ON ayoungvest.* TO 'ayoungvest'@'%' WITH GRANT OPTION;
GRANT ALL PRIVILEGES ON ayoungvest_test.* TO 'ayoungvest'@'%' WITH GRANT OPTION;
GRANT CREATE USER ON *.* TO 'ayoungvest'@'%';
