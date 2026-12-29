import { createApp } from './src/app.js'
const port = Number(process.env.PORT || 3106)
const server = createApp()
server.on('error', (error) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? 'Порт ' + port + ' уже занят. Проверьте, запущено ли приложение, или задайте другой PORT.'
      : error,
  )
  process.exitCode = 1
})
server.listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + server.address().port))
