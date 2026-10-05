// PM2 Ecosystem Config for Plix/UpelFilm (Non-Docker Production)
// Usage: pm2 start ecosystem.config.js --env production

module.exports = {
  apps: [
    {
      name: 'plix-api',
      script: 'server.js',
      cwd: '/opt/plix',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 3000,
        TMDB_API_KEY: 'YOUR_TMDB_API_KEY',
        AUTH_SECRET: 't4DWNMwG1VjCboiVRhORmMG0edOt7FgWmc1+zGzrGDNeWtoSqMK7In0dsWGWnZO2',
        AUTH_USER: 'upel',
        AUTH_PASS_HASH: '100000:18511e9d23be2f0fe9347ed280f9af71:0e66e672e87286da2b134097ee560bef8989260f0234e8e73052c11776b734ac',
        MONGODB_URI: 'mongodb://admin:A9L6G23VL5950GOLHL7qTHX4LDxcw/PpNvL5zaTIG5E=@127.0.0.1:27017/plix?authSource=admin',
        REDIS_URL: 'redis://:EsrBPZXvvBjIO7LinQRZoxfcAjs22/Y8V4q1ZtOT+4g=@127.0.0.1:6379',
        LOG_LEVEL: 'info',
        SENTRY_DSN: '',
      },
      instances: 'max', // Cluster mode - gunakan semua CPU core
      exec_mode: 'cluster',
      watch: false,
      max_memory_restart: '500M',
      error_file: '/var/log/plix/api-error.log',
      out_file: '/var/log/plix/api-out.log',
      log_file: '/var/log/plix/api-combined.log',
      time: true,
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      // Graceful shutdown
      kill_timeout: 5000,
      listen_timeout: 10000,
      // Restart policy
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
    },
  ],
};