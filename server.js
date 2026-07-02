const express = require('express');
const routes = require('./src/routes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static('public'));
app.use('/api', routes);

app.get('/api/health', (req, res) => res.json({ ok: true }));

const server = app.listen(PORT, () => console.log(`Servidor rodando em http://localhost:${PORT}`));
server.requestTimeout = 10 * 60 * 1000; // consultas de todas as turmas podem demorar alguns minutos
