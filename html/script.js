/* ==========================================================================
   PULL-LAMP LOGIN PORTAL — INTERACTIVE PHYSICS & AUTH ENGINE
   Features:
   - Real damped spring-pendulum pull cord (drag, swing, or click/keyboard)
   - Web Audio API synthesized mechanical pull-chain click sound
   - Smooth incandescent warm-up flicker & room illumination reveal
   - Dual-mode auth backend:
       1. Automatic Python SQLite API (when running `python server.py`)
       2. Standalone browser Local Vault (Web Crypto SHA-256 + localStorage)
   - Sign In, Create Account (strength meter), Forgot Password, Social Demo,
     and Authenticated Workspace Dashboard with Remember Me sessions
   ========================================================================== */

(() => {
    'use strict';

    /* ------------------------------------------------------------------------
       DOM REFERENCES
       ------------------------------------------------------------------------ */
    const body = document.body;
    const lampSvg = document.getElementById('lampSvg');
    const pullCordGroup = document.getElementById('pullCordGroup');
    const cordPath = document.getElementById('cordPath');
    const cordKnob = document.getElementById('cordKnob');
    const cordKnobHalo = document.getElementById('cordKnobHalo');
    const cordHitLine = document.getElementById('cordHitLine');
    const cordHitKnob = document.getElementById('cordHitKnob');
    const pullHint = document.getElementById('pullHint');
    const lampStatusTag = document.getElementById('lampStatusTag');
    const lampQuickToggle = document.getElementById('lampQuickToggle');
    const lampQuickLabel = document.getElementById('lampQuickLabel');
    const soundToggle = document.getElementById('soundToggle');
    const soundIconOn = document.getElementById('soundIconOn');
    const soundIconOff = document.getElementById('soundIconOff');

    const authCard = document.getElementById('authCard');
    const badgeText = document.getElementById('badgeText');
    const authHeading = document.getElementById('authHeading');
    const authSubtitle = document.getElementById('authSubtitle');
    const tabSwitcher = document.getElementById('tabSwitcher');
    const tabLogin = document.getElementById('tabLogin');
    const tabRegister = document.getElementById('tabRegister');
    const formAlert = document.getElementById('formAlert');
    const alertMessage = document.getElementById('alertMessage');
    const socialSection = document.getElementById('socialSection');

    const loginForm = document.getElementById('loginForm');
    const loginEmail = document.getElementById('loginEmail');
    const loginPassword = document.getElementById('loginPassword');
    const rememberMe = document.getElementById('rememberMe');
    const loginSubmitBtn = document.getElementById('loginSubmitBtn');

    const registerForm = document.getElementById('registerForm');
    const registerName = document.getElementById('registerName');
    const registerEmail = document.getElementById('registerEmail');
    const registerPassword = document.getElementById('registerPassword');
    const agreeTerms = document.getElementById('agreeTerms');
    const registerSubmitBtn = document.getElementById('registerSubmitBtn');
    const strengthBars = document.querySelectorAll('.strength-bar');
    const strengthText = document.getElementById('strengthText');

    const forgotBtn = document.getElementById('forgotBtn');
    const forgotForm = document.getElementById('forgotForm');
    const resetEmail = document.getElementById('resetEmail');
    const resetNewPassword = document.getElementById('resetNewPassword');
    const resetSubmitBtn = document.getElementById('resetSubmitBtn');
    const backToLoginBtn = document.getElementById('backToLoginBtn');

    const dashboardView = document.getElementById('dashboardView');
    const userAvatar = document.getElementById('userAvatar');
    const userName = document.getElementById('userName');
    const userEmail = document.getElementById('userEmail');
    const statProvider = document.getElementById('statProvider');
    const statRemember = document.getElementById('statRemember');
    const logoutBtn = document.getElementById('logoutBtn');

    const authModePill = document.getElementById('authModePill');
    const toastEl = document.getElementById('toast');

    /* ------------------------------------------------------------------------
       STATE
       ------------------------------------------------------------------------ */
    let isLampOn = false;
    let soundEnabled = true;
    let useServerApi = false;
    let currentView = 'login'; // 'login' | 'register' | 'forgot' | 'dashboard'
    let audioCtx = null;
    let toastTimer = null;

    /* ------------------------------------------------------------------------
       SYNTHESIZED MECHANICAL PULL-CHAIN SOUND (Web Audio API)
       ------------------------------------------------------------------------ */
    function playClickSound(turningOn) {
        if (!soundEnabled) return;
        try {
            if (!audioCtx) {
                audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            }
            if (audioCtx.state === 'suspended') {
                audioCtx.resume();
            }
            const now = audioCtx.currentTime;

            // Crisp short metallic click burst
            const bufferSize = Math.floor(audioCtx.sampleRate * 0.035);
            const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) {
                const decay = Math.exp(-i / (bufferSize * 0.2));
                data[i] = (Math.random() * 2 - 1) * decay;
            }

            const noise = audioCtx.createBufferSource();
            noise.buffer = buffer;

            const filter = audioCtx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(turningOn ? 2400 : 1700, now);
            filter.Q.setValueAtTime(3.2, now);

            const gain = audioCtx.createGain();
            gain.gain.setValueAtTime(0.38, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);

            noise.connect(filter);
            filter.connect(gain);
            gain.connect(audioCtx.destination);
            noise.start(now);

            // Tiny resonant brass snap tone
            const osc = audioCtx.createOscillator();
            const oscGain = audioCtx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(turningOn ? 920 : 620, now);
            osc.frequency.exponentialRampToValueAtTime(turningOn ? 380 : 280, now + 0.04);
            oscGain.gain.setValueAtTime(0.09, now);
            oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

            osc.connect(oscGain);
            oscGain.connect(audioCtx.destination);
            osc.start(now);
            osc.stop(now + 0.05);
        } catch {
            // Audio unavailable in restricted environments — fail silently
        }
    }

    /* ------------------------------------------------------------------------
       LAMP STATE CONTROLLER
       ------------------------------------------------------------------------ */
    function setLampState(nextOn, { animateTug = false, silent = false } = {}) {
        isLampOn = Boolean(nextOn);
        body.classList.toggle('lamp-on', isLampOn);
        pullCordGroup.setAttribute('aria-pressed', String(isLampOn));
        lampQuickLabel.textContent = isLampOn ? 'Turn Off' : 'Turn On';
        lampStatusTag.textContent = isLampOn
            ? 'Lamp On • Pull cord to turn off'
            : 'Lamp Off';

        if (isLampOn) {
            body.classList.remove('lamp-flicker');
            // Force reflow so rapid toggles replay the subtle warm-up flicker
            void body.offsetWidth;
            body.classList.add('lamp-flicker');
            setTimeout(() => body.classList.remove('lamp-flicker'), 580);
        }

        if (!silent) {
            playClickSound(isLampOn);
        }

        if (animateTug) {
            cordPhysics.vy += 420;
            cordPhysics.vx += (Math.random() > 0.5 ? 1 : -1) * 95;
            startPhysicsLoop();
        }

        if (isLampOn && currentView === 'login') {
            setTimeout(() => {
                if (isLampOn && !loginEmail.value) loginEmail.focus({ preventScroll: true });
            }, 420);
        }
    }

    function nudgePullHint() {
        pullHint.classList.remove('attention');
        void pullHint.offsetWidth;
        pullHint.classList.add('attention');
        cordPhysics.vx += 130;
        cordPhysics.vy += 65;
        startPhysicsLoop();
        setTimeout(() => pullHint.classList.remove('attention'), 500);
    }

    /* ------------------------------------------------------------------------
       PHYSICS PULL CORD (Damped Spring-Pendulum in SVG Coordinates)
       ------------------------------------------------------------------------ */
    const ANCHOR_X = 252;
    const ANCHOR_Y = 172;
    const REST_LEN = 100;
    const MAX_STRETCH = 78;
    const MAX_SWAY = 85;
    const TOGGLE_THRESHOLD = 30;

    const cordPhysics = {
        x: ANCHOR_X,
        y: ANCHOR_Y + REST_LEN,
        vx: 0,
        vy: 0,
        dragging: false,
        pointerId: null,
        dragStartX: 0,
        dragStartY: 0,
        triggeredThisDrag: false,
        movedDistance: 0,
        rafId: null,
        lastTime: 0,
    };

    function getSvgPoint(clientX, clientY) {
        const pt = lampSvg.createSVGPoint();
        pt.x = clientX;
        pt.y = clientY;
        const ctm = lampSvg.getScreenCTM();
        if (!ctm) return { x: ANCHOR_X, y: ANCHOR_Y + REST_LEN };
        return pt.matrixTransform(ctm.inverse());
    }

    function renderCord() {
        const dx = cordPhysics.x - ANCHOR_X;
        const dy = cordPhysics.y - ANCHOR_Y;
        const dist = Math.hypot(dx, dy) || 1;

        // Slight natural curve while swinging horizontally
        const ctrlX = ANCHOR_X + dx * 0.48 + cordPhysics.vx * -0.018;
        const ctrlY = ANCHOR_Y + dy * 0.54;
        const angleDeg = (Math.atan2(dx, dy) * -180) / Math.PI;

        cordPath.setAttribute(
            'd',
            `M${ANCHOR_X} ${ANCHOR_Y} Q${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)} ${cordPhysics.x.toFixed(1)} ${cordPhysics.y.toFixed(1)}`
        );

        const knobOffset = Math.min(4, dist * 0.02);
        cordKnob.setAttribute(
            'transform',
            `translate(${cordPhysics.x.toFixed(1)}, ${(cordPhysics.y + knobOffset).toFixed(1)}) rotate(${angleDeg.toFixed(1)})`
        );
        cordKnobHalo.setAttribute('cx', cordPhysics.x.toFixed(1));
        cordKnobHalo.setAttribute('cy', (cordPhysics.y + knobOffset).toFixed(1));
        cordHitKnob.setAttribute('cx', cordPhysics.x.toFixed(1));
        cordHitKnob.setAttribute('cy', cordPhysics.y.toFixed(1));
        cordHitLine.setAttribute('x2', cordPhysics.x.toFixed(1));
        cordHitLine.setAttribute('y2', (cordPhysics.y + 16).toFixed(1));
    }

    function stepPhysics(timestamp) {
        if (!cordPhysics.lastTime) cordPhysics.lastTime = timestamp;
        const dt = Math.min(0.032, (timestamp - cordPhysics.lastTime) / 1000);
        cordPhysics.lastTime = timestamp;

        if (!cordPhysics.dragging) {
            const targetX = ANCHOR_X;
            const targetY = ANCHOR_Y + REST_LEN;

            // Damped harmonic spring constants
            const stiffness = 195;
            const damping = 11.5;

            const ax = (targetX - cordPhysics.x) * stiffness - cordPhysics.vx * damping;
            const ay = (targetY - cordPhysics.y) * stiffness - cordPhysics.vy * damping;

            cordPhysics.vx += ax * dt;
            cordPhysics.vy += ay * dt;
            cordPhysics.x += cordPhysics.vx * dt;
            cordPhysics.y += cordPhysics.vy * dt;

            renderCord();

            const settled =
                Math.abs(cordPhysics.x - targetX) < 0.15 &&
                Math.abs(cordPhysics.y - targetY) < 0.15 &&
                Math.abs(cordPhysics.vx) < 0.5 &&
                Math.abs(cordPhysics.vy) < 0.5;

            if (settled) {
                cordPhysics.x = targetX;
                cordPhysics.y = targetY;
                cordPhysics.vx = 0;
                cordPhysics.vy = 0;
                cordPhysics.rafId = null;
                cordPhysics.lastTime = 0;
                renderCord();
                return;
            }
        } else {
            renderCord();
        }

        cordPhysics.rafId = requestAnimationFrame(stepPhysics);
    }

    function startPhysicsLoop() {
        if (cordPhysics.rafId) return;
        cordPhysics.lastTime = 0;
        cordPhysics.rafId = requestAnimationFrame(stepPhysics);
    }

    pullCordGroup.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        cordPhysics.dragging = true;
        cordPhysics.pointerId = e.pointerId;
        cordPhysics.triggeredThisDrag = false;
        cordPhysics.movedDistance = 0;
        cordPhysics.dragStartX = e.clientX;
        cordPhysics.dragStartY = e.clientY;
        pullCordGroup.setPointerCapture(e.pointerId);
        startPhysicsLoop();
    });

    pullCordGroup.addEventListener('pointermove', (e) => {
        if (!cordPhysics.dragging || e.pointerId !== cordPhysics.pointerId) return;
        const pt = getSvgPoint(e.clientX, e.clientY);

        cordPhysics.movedDistance = Math.hypot(
            e.clientX - cordPhysics.dragStartX,
            e.clientY - cordPhysics.dragStartY
        );

        const rawDx = pt.x - ANCHOR_X;
        const rawDy = pt.y - ANCHOR_Y;

        const clampedDx = Math.max(-MAX_SWAY, Math.min(MAX_SWAY, rawDx));
        const clampedDy = Math.max(REST_LEN - 12, Math.min(REST_LEN + MAX_STRETCH, rawDy));

        cordPhysics.x = ANCHOR_X + clampedDx;
        cordPhysics.y = ANCHOR_Y + clampedDy;
        cordPhysics.vx = 0;
        cordPhysics.vy = 0;

        // Trigger toggle cleanly once pulled past threshold
        const pullDelta = clampedDy - REST_LEN;
        if (pullDelta >= TOGGLE_THRESHOLD && !cordPhysics.triggeredThisDrag) {
            cordPhysics.triggeredThisDrag = true;
            setLampState(!isLampOn);
        }

        renderCord();
    });

    function endCordDrag(e) {
        if (!cordPhysics.dragging || e.pointerId !== cordPhysics.pointerId) return;
        cordPhysics.dragging = false;
        try {
            pullCordGroup.releasePointerCapture(e.pointerId);
        } catch {
            // Ignore if capture already released
        }

        // Also allow a quick click/tap on the knob to tug and toggle
        if (!cordPhysics.triggeredThisDrag && cordPhysics.movedDistance < 12) {
            setLampState(!isLampOn, { animateTug: true });
        } else if (cordPhysics.triggeredThisDrag) {
            cordPhysics.vy = -120;
        }

        startPhysicsLoop();
    }

    pullCordGroup.addEventListener('pointerup', endCordDrag);
    pullCordGroup.addEventListener('pointercancel', endCordDrag);

    pullCordGroup.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setLampState(!isLampOn, { animateTug: true });
        }
    });

    // Gentle welcome sway on initial load
    setTimeout(() => {
        cordPhysics.vx = 28;
        startPhysicsLoop();
    }, 500);

    // Utility top buttons & keyboard shortcut (Alt+L)
    lampQuickToggle.addEventListener('click', () => {
        setLampState(!isLampOn, { animateTug: true });
    });

    soundToggle.addEventListener('click', () => {
        soundEnabled = !soundEnabled;
        soundToggle.setAttribute('aria-pressed', String(soundEnabled));
        soundIconOn.classList.toggle('hidden', !soundEnabled);
        soundIconOff.classList.toggle('hidden', soundEnabled);
        showToast(soundEnabled ? 'Pull-chain sound enabled' : 'Sound muted');
    });

    document.addEventListener('keydown', (e) => {
        if (e.altKey && e.key.toLowerCase() === 'l') {
            e.preventDefault();
            setLampState(!isLampOn, { animateTug: true });
        }
    });

    // Clicking the dimmed card hints the user to pull the cord
    authCard.addEventListener('click', () => {
        if (!isLampOn) {
            nudgePullHint();
            showToast('Pull the lamp string to illuminate the login portal');
        }
    });

    /* ------------------------------------------------------------------------
       UI HELPERS (Alerts, Toasts, Views, Password Toggle, Strength Meter)
       ------------------------------------------------------------------------ */
    function showToast(message) {
        toastEl.textContent = message;
        toastEl.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3200);
    }

    function showAlert(type, message) {
        formAlert.className = `form-alert show ${type}`;
        alertMessage.textContent = message;
    }

    function clearAlert() {
        formAlert.className = 'form-alert';
        alertMessage.textContent = '';
    }

    function clearInvalids(form) {
        form.querySelectorAll('.invalid').forEach((el) => el.classList.remove('invalid'));
    }

    function setLoading(btn, loading, defaultText) {
        const label = btn.querySelector('.btn-label');
        const arrow = btn.querySelector('.btn-arrow');
        btn.disabled = loading;
        if (loading) {
            if (label) label.textContent = 'Please wait...';
            if (arrow) arrow.classList.add('hidden');
            if (!btn.querySelector('.spinner')) {
                const spinner = document.createElement('span');
                spinner.className = 'spinner';
                btn.prepend(spinner);
            }
        } else {
            const spinner = btn.querySelector('.spinner');
            if (spinner) spinner.remove();
            if (label) label.textContent = defaultText;
            if (arrow) arrow.classList.remove('hidden');
        }
    }

    function switchView(view, user = null) {
        currentView = view;
        clearAlert();

        loginForm.classList.remove('active');
        registerForm.classList.remove('active');
        forgotForm.classList.remove('active');
        dashboardView.classList.remove('active');

        tabLogin.classList.toggle('active', view === 'login');
        tabRegister.classList.toggle('active', view === 'register');
        tabLogin.setAttribute('aria-selected', String(view === 'login'));
        tabRegister.setAttribute('aria-selected', String(view === 'register'));

        if (view === 'login') {
            tabSwitcher.classList.remove('hidden');
            socialSection.classList.remove('hidden');
            tabSwitcher.dataset.active = 'login';
            badgeText.textContent = 'ACTIVE WORKSPACE';
            authHeading.textContent = 'Welcome Back';
            authSubtitle.textContent = 'Please enter your details to sign in';
            loginForm.classList.add('active');
        } else if (view === 'register') {
            tabSwitcher.classList.remove('hidden');
            socialSection.classList.remove('hidden');
            tabSwitcher.dataset.active = 'register';
            badgeText.textContent = 'NEW WORKSPACE';
            authHeading.textContent = 'Create Account';
            authSubtitle.textContent = 'Set up your secure workspace access';
            registerForm.classList.add('active');
        } else if (view === 'forgot') {
            tabSwitcher.classList.add('hidden');
            socialSection.classList.add('hidden');
            badgeText.textContent = 'ACCOUNT RECOVERY';
            authHeading.textContent = 'Reset Password';
            authSubtitle.textContent = 'Enter your email and choose a new password';
            forgotForm.classList.add('active');
        } else if (view === 'dashboard' && user) {
            tabSwitcher.classList.add('hidden');
            socialSection.classList.add('hidden');
            badgeText.textContent = 'AUTHENTICATED';
            authHeading.textContent = `Hi, ${(user.name || 'Member').split(' ')[0]}`;
            authSubtitle.textContent = 'Your workspace session is active and verified';
            dashboardView.classList.add('active');

            const initials = (user.name || user.email || 'U')
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((s) => s[0].toUpperCase())
                .join('');
            userAvatar.textContent = initials || 'U';
            userName.textContent = user.name || 'Workspace Member';
            userEmail.textContent = user.email || '';
            statProvider.textContent = user.provider || 'Email / Password';
            statRemember.textContent = user.remember ? '30 Days' : 'Browser Session';
        }
    }

    tabLogin.addEventListener('click', () => switchView('login'));
    tabRegister.addEventListener('click', () => switchView('register'));
    forgotBtn.addEventListener('click', () => {
        resetEmail.value = loginEmail.value.trim();
        switchView('forgot');
    });
    backToLoginBtn.addEventListener('click', () => switchView('login'));

    // Show / Hide Password buttons
    document.querySelectorAll('.toggle-password').forEach((btn) => {
        btn.addEventListener('click', () => {
            const target = document.getElementById(btn.dataset.target);
            if (!target) return;
            const isHidden = target.type === 'password';
            target.type = isHidden ? 'text' : 'password';
            btn.querySelector('.eye-open').classList.toggle('hidden', isHidden);
            btn.querySelector('.eye-closed').classList.toggle('hidden', !isHidden);
        });
    });

    // Live Password Strength Meter
    function evaluateStrength(pw) {
        let score = 0;
        if (pw.length >= 6) score++;
        if (pw.length >= 10) score++;
        if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
        if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score++;
        return pw.length === 0 ? 0 : Math.max(1, score);
    }

    registerPassword.addEventListener('input', () => {
        const score = evaluateStrength(registerPassword.value);
        const colors = ['', '#f87171', '#fb923c', '#e8bf5b', '#4ade80'];
        const labels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
        strengthBars.forEach((bar, i) => {
            bar.style.background = i < score ? colors[score] : 'rgba(255, 255, 255, 0.08)';
        });
        strengthText.textContent = labels[score];
        strengthText.style.color = score ? colors[score] : 'var(--text-dim)';
    });

    /* ------------------------------------------------------------------------
       DUAL-MODE AUTHENTICATION LAYER (Python SQLite API or Local Vault)
       ------------------------------------------------------------------------ */
    const USERS_KEY = 'pullLamp_users_v1';
    const SESSION_KEY = 'pullLamp_session_v1';

    function isValidEmail(email) {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    }

    async function hashPasswordLocal(password, salt) {
        if (window.crypto && crypto.subtle) {
            const enc = new TextEncoder().encode(`${salt}:${password}`);
            const buf = await crypto.subtle.digest('SHA-256', enc);
            return Array.from(new Uint8Array(buf))
                .map((b) => b.toString(16).padStart(2, '0'))
                .join('');
        }
        // Simple non-crypto fallback only for ancient/non-secure contexts
        let hash = 0;
        const str = `${salt}:${password}`;
        for (let i = 0; i < str.length; i++) {
            hash = (hash << 5) - hash + str.charCodeAt(i);
            hash |= 0;
        }
        return `legacy_${Math.abs(hash).toString(16)}`;
    }

    function makeSalt() {
        if (window.crypto && crypto.getRandomValues) {
            const arr = new Uint8Array(12);
            crypto.getRandomValues(arr);
            return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
        }
        return Math.random().toString(36).slice(2, 14);
    }

    function loadLocalUsers() {
        try {
            return JSON.parse(localStorage.getItem(USERS_KEY) || '[]');
        } catch {
            return [];
        }
    }

    function saveLocalUsers(users) {
        localStorage.setItem(USERS_KEY, JSON.stringify(users));
    }

    function saveLocalSession(session) {
        const store = session.remember ? localStorage : sessionStorage;
        localStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(SESSION_KEY);
        store.setItem(SESSION_KEY, JSON.stringify(session));
    }

    function loadLocalSession() {
        try {
            return (
                JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null') ||
                JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')
            );
        } catch {
            return null;
        }
    }

    function clearLocalSession() {
        localStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(SESSION_KEY);
    }

    async function apiRequest(path, options = {}) {
        const res = await fetch(path, {
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
            ...options,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(data.error || 'Request failed. Please try again.');
        }
        return data;
    }

    async function detectBackend() {
        if (location.protocol === 'file:') {
            authModePill.textContent = 'Local Vault (Standalone)';
            const existing = loadLocalSession();
            if (existing) switchView('dashboard', existing);
            return;
        }
        try {
            const data = await apiRequest('/api/session', { method: 'GET' });
            useServerApi = true;
            authModePill.textContent = 'Python SQLite API Live';
            authModePill.classList.add('server');
            if (data.authenticated && data.user) {
                switchView('dashboard', data.user);
            }
        } catch {
            useServerApi = false;
            authModePill.textContent = 'Local Vault (Offline)';
            const existing = loadLocalSession();
            if (existing) switchView('dashboard', existing);
        }
    }

    /* ------------------------------------------------------------------------
       FORM HANDLERS
       ------------------------------------------------------------------------ */
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearAlert();
        clearInvalids(loginForm);

        const email = loginEmail.value.trim().toLowerCase();
        const password = loginPassword.value;
        const remember = rememberMe.checked;

        if (!email || !isValidEmail(email)) {
            loginEmail.classList.add('invalid');
            loginEmail.focus();
            showAlert('error', 'Please enter a valid email address.');
            return;
        }
        if (!password) {
            loginPassword.classList.add('invalid');
            loginPassword.focus();
            showAlert('error', 'Please fill out your password.');
            return;
        }

        setLoading(loginSubmitBtn, true, 'Sign In to Account');
        try {
            let user;
            if (useServerApi) {
                const res = await apiRequest('/api/login', {
                    method: 'POST',
                    body: JSON.stringify({ email, password, remember }),
                });
                user = { ...res.user, remember, provider: 'Email / Password' };
            } else {
                await new Promise((r) => setTimeout(r, 420));
                const users = loadLocalUsers();
                const found = users.find((u) => u.email === email);
                if (!found) {
                    throw new Error('No account found for that email. Switch to Create Account to sign up.');
                }
                const computed = await hashPasswordLocal(password, found.salt);
                if (computed !== found.hash) {
                    throw new Error('Incorrect password. Please try again or use Forgot password.');
                }
                user = { name: found.name, email: found.email, remember, provider: 'Email / Password' };
                saveLocalSession(user);
            }
            loginPassword.value = '';
            switchView('dashboard', user);
            showToast(`Welcome back, ${user.name.split(' ')[0]}!`);
        } catch (err) {
            showAlert('error', err.message);
        } finally {
            setLoading(loginSubmitBtn, false, 'Sign In to Account');
        }
    });

    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearAlert();
        clearInvalids(registerForm);

        const name = registerName.value.trim();
        const email = registerEmail.value.trim().toLowerCase();
        const password = registerPassword.value;

        if (name.length < 2) {
            registerName.classList.add('invalid');
            registerName.focus();
            showAlert('error', 'Please enter your full name.');
            return;
        }
        if (!isValidEmail(email)) {
            registerEmail.classList.add('invalid');
            registerEmail.focus();
            showAlert('error', 'Please enter a valid email address.');
            return;
        }
        if (password.length < 6) {
            registerPassword.classList.add('invalid');
            registerPassword.focus();
            showAlert('error', 'Password must be at least 6 characters long.');
            return;
        }
        if (!agreeTerms.checked) {
            showAlert('error', 'Please agree to the Terms & Privacy to continue.');
            return;
        }

        setLoading(registerSubmitBtn, true, 'Create Account');
        try {
            let user;
            if (useServerApi) {
                const res = await apiRequest('/api/register', {
                    method: 'POST',
                    body: JSON.stringify({ name, email, password, remember: true }),
                });
                user = { ...res.user, remember: true, provider: 'Email / Password' };
            } else {
                await new Promise((r) => setTimeout(r, 450));
                const users = loadLocalUsers();
                if (users.some((u) => u.email === email)) {
                    throw new Error('An account with this email already exists. Please sign in.');
                }
                const salt = makeSalt();
                const hash = await hashPasswordLocal(password, salt);
                users.push({ name, email, salt, hash, createdAt: new Date().toISOString() });
                saveLocalUsers(users);
                user = { name, email, remember: true, provider: 'Email / Password' };
                saveLocalSession(user);
            }
            registerForm.reset();
            strengthBars.forEach((b) => (b.style.background = 'rgba(255, 255, 255, 0.08)'));
            strengthText.textContent = '';
            switchView('dashboard', user);
            showToast('Account created & signed in!');
        } catch (err) {
            showAlert('error', err.message);
        } finally {
            setLoading(registerSubmitBtn, false, 'Create Account');
        }
    });

    forgotForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearAlert();
        clearInvalids(forgotForm);

        const email = resetEmail.value.trim().toLowerCase();
        const newPassword = resetNewPassword.value;

        if (!isValidEmail(email)) {
            resetEmail.classList.add('invalid');
            resetEmail.focus();
            showAlert('error', 'Please enter a valid registered email.');
            return;
        }
        if (newPassword.length < 6) {
            resetNewPassword.classList.add('invalid');
            resetNewPassword.focus();
            showAlert('error', 'New password must be at least 6 characters.');
            return;
        }

        setLoading(resetSubmitBtn, true, 'Update Password');
        try {
            if (useServerApi) {
                await apiRequest('/api/reset-password', {
                    method: 'POST',
                    body: JSON.stringify({ email, newPassword }),
                });
            } else {
                await new Promise((r) => setTimeout(r, 400));
                const users = loadLocalUsers();
                const idx = users.findIndex((u) => u.email === email);
                if (idx === -1) {
                    throw new Error('No local account matches that email address.');
                }
                const salt = makeSalt();
                users[idx].salt = salt;
                users[idx].hash = await hashPasswordLocal(newPassword, salt);
                saveLocalUsers(users);
            }
            resetNewPassword.value = '';
            loginEmail.value = email;
            switchView('login');
            showAlert('success', 'Password updated! You can now sign in with your new password.');
        } catch (err) {
            showAlert('error', err.message);
        } finally {
            setLoading(resetSubmitBtn, false, 'Update Password');
        }
    });

    // Social OAuth demo buttons (cleanly sign in to a local preview session)
    document.querySelectorAll('.btn-social').forEach((btn) => {
        btn.addEventListener('click', () => {
            const provider = btn.dataset.provider;
            const user = {
                name: `${provider} Demo User`,
                email: `demo@${provider.toLowerCase()}.example`,
                provider: `${provider} OAuth`,
                remember: rememberMe.checked,
            };
            if (!useServerApi) {
                saveLocalSession(user);
            }
            switchView('dashboard', user);
            showToast(`Signed in via ${provider} (demo preview)`);
        });
    });

    // Logout
    logoutBtn.addEventListener('click', async () => {
        if (useServerApi) {
            try {
                await apiRequest('/api/logout', { method: 'POST' });
            } catch {
                // Proceed clearing client UI regardless
            }
        }
        clearLocalSession();
        switchView('login');
        showToast('Signed out successfully');
    });

    /* ------------------------------------------------------------------------
       INITIALIZE
       ------------------------------------------------------------------------ */
    renderCord();
    detectBackend();
})();
