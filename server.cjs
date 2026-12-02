const {createApp} = require('./hostinger/app.cjs');

const port = Number(process.env.PORT || 3000);
const server = createApp().listen(port, '0.0.0.0', () => {
  console.log('Prévia do Instituto Mais Amor disponível na porta ' + server.address().port);
});
