const express = require('express');
const routes = require('./src/routes');
const { ErroApp, responderErro, logErro } = require('./src/erros');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static('public'));
app.use('/api', routes);

app.get('/api/health', (req, res) => res.json({ ok: true }));

// qualquer erro nao tratado nas rotas vira EF-900 com o codigo na resposta
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  responderErro(res, err, 'EF-900');
});

// no Express 5 o callback do listen tambem e' chamado com o erro (tratado em server.on('error'))
const server = app.listen(PORT, (err) => {
  if (!err) console.log(`Servidor rodando em http://localhost:${PORT}`);
});
server.requestTimeout = 10 * 60 * 1000; // consultas de todas as turmas podem demorar alguns minutos
server.on('error', (err) => {
  logErro(new ErroApp(err.code === 'EADDRINUSE' ? 'EF-003' : 'EF-900', `porta ${PORT}`, err));
  process.exit(1);
});
