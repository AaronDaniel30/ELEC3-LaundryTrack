(() => {
    'use strict';
    const button = document.getElementById('pwaInstall');
    const status = document.getElementById('pwaInstallStatus');
    const help = document.getElementById('pwaInstallHelp');
    const standalone = window.matchMedia('(display-mode: standalone)');
    let pendingPrompt = null;
    const installed = () => {
        pendingPrompt = null;
        button.hidden = true;
        help.hidden = true;
        button.setAttribute('aria-expanded', 'false');
        status.textContent = 'You are using LaundryTrack as an installed app.';
    };
    if (standalone.matches || navigator.standalone === true) installed();
    window.addEventListener('beforeinstallprompt', event => {
        event.preventDefault();
        pendingPrompt = event;
        button.hidden = false;
        status.textContent = 'Install LaundryTrack on this device.';
    });
    window.addEventListener('appinstalled', installed);
    standalone.addEventListener?.('change', event => { if (event.matches) installed(); });
    button.addEventListener('click', async () => {
        if (!pendingPrompt) {
            help.hidden = !help.hidden;
            button.setAttribute('aria-expanded', String(!help.hidden));
            return;
        }
        const prompt = pendingPrompt;
        pendingPrompt = null;
        button.disabled = true;
        try {
            await prompt.prompt();
            const choice = await prompt.userChoice;
            if (choice.outcome === 'accepted') {
                if (!button.hidden) status.textContent = 'Installation accepted. Open LaundryTrack from your device.';
            } else status.textContent = 'Installation canceled. You can install from your browser menu.';
        } catch {
            status.textContent = 'The install prompt is unavailable. Use the browser menu instead.';
            help.hidden = false;
            button.setAttribute('aria-expanded', 'true');
        } finally { button.disabled = false; }
    });
    if ('serviceWorker' in navigator && window.isSecureContext) {
        navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
            .catch(error => console.warn('LaundryTrack PWA registration failed:', error.message));
    }
})();
