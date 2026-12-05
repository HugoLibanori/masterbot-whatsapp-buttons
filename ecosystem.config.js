const path = require("path");

module.exports = {
  apps: [
    {
      name: "bot",
      cwd: path.resolve(__dirname, "backend"),
      script: "dist/app.js",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_restarts: 10,
      restart_delay: 4000,
      min_uptime: "10s",
      env: {
        NODE_ENV: "production",
        PORT: 4000,
      },
    },
    {
      name: "frontend",
      cwd: path.resolve(__dirname, "frontend"),
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3000",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_restarts: 10,
      restart_delay: 4000,
      min_uptime: "10s",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
    },
  ],
};

