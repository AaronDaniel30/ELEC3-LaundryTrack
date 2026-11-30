import app from './app.js';

const PORT = Number(process.env.PORT || 3000);

app.listen(PORT, '0.0.0.0', () => {
    console.log('================================');
    console.log(' LaundryTrack Server');
    console.log('================================');
    console.log(`Running at http://localhost:${PORT}`);
    console.log(`Health: http://localhost:${PORT}/api/health`);
    console.log('================================');
});