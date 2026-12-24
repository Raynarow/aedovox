// Datos del sitio que se cambian sin tocar el resto del código.
window.VOZ_CONFIG = {
  donar: 'https://ko-fi.com/raynarow',  // enlace para donar (Ko-fi, Open Collective, Mercado Pago…). Vacío: el botón avisa que viene pronto.
  codigo: 'https://github.com/Raynarow/aedovox', // enlace al código en GitHub. Vacío: no se muestra.
  cafecito: 'https://cafecito.app/raynarow', // enlace de Cafecito (https://cafecito.app/usuario). Vacío: no se muestra.
  // Billeteras para donar con cripto. Vacío: no se muestra.
  // qr: imagen del QR que da la billetera (en img/). acepta: qué se puede mandar por esa red.
  cripto: [
    { nombre: 'Solana', red: 'Solana', acepta: 'SOL, USDC, USDT y otros tokens de Solana',
      direccion: 'Dzi6azjpfKPsKrFoYVAqwWKLDrLefxnxB5ELSYt57vHG', qr: 'img/qr-solana.png' },
    { nombre: 'BNB Chain', red: 'BNB Smart Chain (BEP20)', acepta: 'BNB, USDT, USDC y otros tokens BEP20',
      direccion: '0x1eb78ab341a0d71ceb9211a472c1ba4eec486b20', qr: 'img/qr-bnb.png' },
    { nombre: 'Ethereum', red: 'Ethereum (ERC20)', acepta: 'ETH, USDT, USDC y otros tokens ERC20',
      direccion: '0x1eb78ab341a0d71ceb9211a472c1ba4eec486b20', qr: 'img/qr-ethereum.png' },
  ],
};
