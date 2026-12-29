/**
 * IRACALCULATOR (iracalculator.online) — MAIN INTERACTION & ACCESSIBILITY SCRIPTS
 * Theme Switcher, Mobile Navigation, Interactive Tooltips, FAQ Accordions & Validation
 */

(function () {
  'use strict';

  // ---------------------------------------------------------------
  // 0. Theme Controller — light / dark / follow the system
  // ---------------------------------------------------------------
  function initTheme() {
    const STORAGE_KEY = 'ira_theme_mode';
    const MODES = ['light', 'dark', 'system'];
    const THEME_COLOR = { light: '#F8F6F0', dark: '#0F1512' };

    const root = document.documentElement;
    const toggle = document.getElementById('theme-toggle');
    const popover = document.getElementById('theme-popover');
    const options = popover ? Array.from(popover.querySelectorAll('[data-theme-value]')) : [];
    const media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    const metaTheme = document.querySelector('meta[name="theme-color"]');

    function readMode() {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (MODES.indexOf(saved) !== -1) return saved;
      } catch (e) {}
      return 'system';
    }

    function writeMode(mode) {
      try {
        localStorage.setItem(STORAGE_KEY, mode);
      } catch (e) {}
    }

    function resolveTheme(mode) {
      if (mode === 'light' || mode === 'dark') return mode;
      return media && media.matches ? 'dark' : 'light';
    }

    let themeSwitchTimer = null;

    function paint(mode) {
      const theme = resolveTheme(mode);
      const prevTheme = root.getAttribute('data-theme');
      const changed = prevTheme && prevTheme !== theme;
      if (changed) {
        if (themeSwitchTimer) {
          window.clearTimeout(themeSwitchTimer);
          themeSwitchTimer = null;
        }
        root.classList.add('theme-switching');
      }
      root.setAttribute('data-theme', theme);
      root.setAttribute('data-theme-mode', mode);
      if (changed) {
        void root.offsetWidth;
        themeSwitchTimer = window.setTimeout(() => {
          root.classList.remove('theme-switching');
          themeSwitchTimer = null;
        }, 60);
      }
      if (metaTheme) metaTheme.setAttribute('content', THEME_COLOR[theme]);

      if (toggle) {
        const label = 'Color theme: ' + mode.charAt(0).toUpperCase() + mode.slice(1);
        toggle.setAttribute('aria-label', label);
        toggle.setAttribute('title', label);
      }

      options.forEach(option => {
        option.setAttribute(
          'aria-checked',
          option.getAttribute('data-theme-value') === mode ? 'true' : 'false'
        );
      });
    }

    function setMode(mode, persist) {
      if (MODES.indexOf(mode) === -1) mode = 'system';
      if (persist) writeMode(mode);
      paint(mode);
    }

    function openMenu() {
      if (!popover || !toggle) return;
      popover.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      const checked = popover.querySelector('[aria-checked="true"]') || options[0];
      if (checked) checked.focus();
    }

    function closeMenu(returnFocus) {
      if (!popover || !toggle) return;
      popover.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      if (returnFocus) toggle.focus();
    }

    setMode(readMode(), false);

    if (toggle && popover) {
      toggle.addEventListener('click', (e) => {
        e.stopPropagation();
        if (popover.hidden) openMenu();
        else closeMenu(false);
      });

      options.forEach(option => {
        option.addEventListener('click', () => {
          setMode(option.getAttribute('data-theme-value'), true);
          closeMenu(true);
        });
      });

      popover.addEventListener('keydown', (e) => {
        const current = options.indexOf(document.activeElement);
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          if (!options.length) return;
          const step = e.key === 'ArrowDown' ? 1 : -1;
          options[(current + step + options.length) % options.length].focus();
        }
      });

      document.addEventListener('click', (e) => {
        if (!popover.hidden && !popover.contains(e.target) && !toggle.contains(e.target)) {
          closeMenu(false);
        }
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !popover.hidden) closeMenu(true);
      });
    }

    if (media) {
      const onSystemChange = () => {
        if (readMode() === 'system') paint('system');
      };
      if (typeof media.addEventListener === 'function') media.addEventListener('change', onSystemChange);
      else if (typeof media.addListener === 'function') media.addListener(onSystemChange);
    }

    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEY) paint(readMode());
    });
  }

  function initApp() {
    initTheme();

    // -------------------------------------------------------------
    // 1. Mobile Navigation & Drawer Management
    // -------------------------------------------------------------
    const mobileBtn = document.querySelector('.mobile-menu-btn');
    const siteNav = document.querySelector('.site-nav');
    const overlay = document.querySelector('.mobile-overlay');
    const closeBtn = document.querySelector('.mobile-nav-close');

    function openMobileMenu() {
      if (!siteNav) return;
      siteNav.classList.add('nav-open');
      if (overlay) overlay.classList.add('active');
      if (mobileBtn) mobileBtn.setAttribute('aria-expanded', 'true');
      document.body.classList.add('menu-open');
    }

    function closeMobileMenu() {
      if (!siteNav) return;
      siteNav.classList.remove('nav-open');
      if (overlay) overlay.classList.remove('active');
      if (mobileBtn) mobileBtn.setAttribute('aria-expanded', 'false');
      document.body.classList.remove('menu-open');
    }

    if (mobileBtn && siteNav) {
      mobileBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (siteNav.classList.contains('nav-open')) closeMobileMenu();
        else openMobileMenu();
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeMobileMenu();
      });
    }

    if (overlay) overlay.addEventListener('click', closeMobileMenu);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeMobileMenu();
        hideAllTooltips(true);
      }
    });

    // Match CSS drawer breakpoint (820px) and auto-close on resize to desktop
    if (siteNav) {
      siteNav.querySelectorAll('.nav-link, .nav-cta').forEach(link => {
        link.addEventListener('click', () => {
          if (window.innerWidth <= 820) closeMobileMenu();
        });
      });
      window.addEventListener('resize', () => {
        if (window.innerWidth > 820 && siteNav.classList.contains('nav-open')) closeMobileMenu();
      });
    }

    // -------------------------------------------------------------
    // 2. Interactive Tooltips (Touch-Friendly Popovers)
    // -------------------------------------------------------------
    let activeTooltipPopover = null;
    let activeTooltipTrigger = null;
    let tooltipCounter = 0;

    function hideAllTooltips(restoreFocus = false) {
      const prevTrigger = activeTooltipTrigger;
      if (activeTooltipPopover) {
        activeTooltipPopover.remove();
        activeTooltipPopover = null;
      }
      activeTooltipTrigger = null;
      document.querySelectorAll('.tooltip-btn').forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-expanded', 'false');
        b.removeAttribute('aria-describedby');
      });
      if (restoreFocus && prevTrigger && typeof prevTrigger.focus === 'function') {
        prevTrigger.focus();
      }
    }

    document.querySelectorAll('.tooltip-btn').forEach(btn => {
      tooltipCounter += 1;
      const tipId = `ira-tooltip-${tooltipCounter}`;
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', tipId);

      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();

        const text = btn.getAttribute('data-tooltip') || btn.getAttribute('title') || '';
        if (!text) return;

        const isAlreadyOpen = activeTooltipTrigger === btn;
        hideAllTooltips(false);
        if (isAlreadyOpen) return;

        btn.classList.add('active');
        btn.setAttribute('aria-expanded', 'true');
        btn.setAttribute('aria-describedby', tipId);
        activeTooltipTrigger = btn;

        const popover = document.createElement('div');
        popover.id = tipId;
        popover.className = 'tooltip-popover';
        popover.setAttribute('role', 'tooltip');
        popover.innerHTML = `
          <div class="tooltip-popover-content">
            <p></p>
            <button type="button" class="tooltip-close" aria-label="Close tooltip">&times;</button>
          </div>
        `;
        popover.querySelector('p').textContent = text;

        document.body.appendChild(popover);
        activeTooltipPopover = popover;

        const rect = btn.getBoundingClientRect();
        const popoverWidth = Math.min(300, Math.max(220, window.innerWidth - 24));
        popover.style.width = popoverWidth + 'px';

        let left = rect.left + rect.width / 2 - popoverWidth / 2;
        if (left < 12) left = 12;
        if (left + popoverWidth > window.innerWidth - 12) left = window.innerWidth - 12 - popoverWidth;

        let top = rect.bottom + window.scrollY + 8;
        if (rect.bottom + 160 > window.innerHeight && rect.top > 160) {
          top = rect.top + window.scrollY - 8;
          popover.classList.add('popover-above');
        }

        popover.style.left = `${left}px`;
        popover.style.top = `${top}px`;

        const closeX = popover.querySelector('.tooltip-close');
        if (closeX) {
          closeX.addEventListener('click', (ev) => {
            ev.stopPropagation();
            hideAllTooltips(true);
          });
        }
      });
    });

    document.addEventListener('click', (e) => {
      if (activeTooltipPopover && !activeTooltipPopover.contains(e.target) && e.target !== activeTooltipTrigger) {
        hideAllTooltips(false);
      }
    });

    // -------------------------------------------------------------
    // 3. FAQ Accordion
    // -------------------------------------------------------------
    document.querySelectorAll('.faq-question').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = btn.closest('.faq-item');
        const isActive = item.classList.contains('active');

        document.querySelectorAll('.faq-item').forEach(other => {
          if (other !== item) {
            other.classList.remove('active');
            const otherBtn = other.querySelector('.faq-question');
            if (otherBtn) otherBtn.setAttribute('aria-expanded', 'false');
          }
        });

        item.classList.toggle('active', !isActive);
        btn.setAttribute('aria-expanded', !isActive ? 'true' : 'false');
      });
    });

    // -------------------------------------------------------------
    // 4. Scroll Animations (IntersectionObserver)
    // -------------------------------------------------------------
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) entry.target.classList.add('is-visible');
        });
      }, { threshold: 0.1 });

      document.querySelectorAll('.fade-in-section, .guide-card').forEach(el => observer.observe(el));
    }

    // -------------------------------------------------------------
    // 6. Inline Form Validation (distinct min/max messages, preserves aria-describedby)
    // -------------------------------------------------------------
    const VALIDATION_RULES = [
      {
        id: 'input-balance',
        min: 0,
        max: 50000000,
        minMsg: "Balance can't be negative.",
        maxMsg: 'Enter a balance up to $50,000,000.'
      },
      {
        id: 'input-growth',
        min: -30,
        max: 20,
        minMsg: 'Enter an expected return between -30% and 20%.',
        maxMsg: 'Enter an expected return between -30% and 20%.'
      },
      {
        id: 'input-death-year',
        min: 2020,
        max: 2026,
        integer: true,
        minMsg: 'Pre-2020 deaths follow pre-SECURE Act lifetime-stretch rules (unsupported by this 10-year tool).',
        maxMsg: 'Enter an owner death year between 2020 and 2026.'
      },
      {
        id: 'input-income',
        min: 0,
        max: 10000000,
        minMsg: "Income can't be negative.",
        maxMsg: 'Enter an income up to $10,000,000.'
      },
      {
        id: 'input-age',
        min: 0,
        max: 120,
        integer: true,
        minMsg: 'Enter an age between 0 and 120.',
        maxMsg: 'Enter an age between 0 and 120.'
      },
      {
        id: 'input-income-growth',
        min: 0,
        max: 15,
        minMsg: "Income growth can't be negative.",
        maxMsg: 'Enter income growth between 0% and 15%.'
      },
      {
        id: 'input-discount-rate',
        min: 0,
        max: 20,
        minMsg: "PV discount rate can't be negative.",
        maxMsg: 'Enter a PV discount rate between 0% and 20%.'
      },
      {
        id: 'input-reinvest-drag',
        min: 0,
        max: 37,
        minMsg: "Reinvestment tax drag can't be negative.",
        maxMsg: 'Enter a reinvestment tax drag between 0% and 37%.'
      },
      {
        id: 'input-custom-state',
        min: 0,
        max: 20,
        minMsg: "Custom state tax rate can't be negative.",
        maxMsg: 'Enter a custom state tax rate between 0% and 20%.'
      },
      {
        id: 'rvt-balance',
        min: 0,
        max: 50000000,
        minMsg: "Balance can't be negative.",
        maxMsg: 'Enter a balance up to $50,000,000.'
      },
      {
        id: 'rvt-contribution',
        min: 0,
        max: 100000,
        minMsg: "Contribution can't be negative.",
        maxMsg: 'Enter a contribution up to $100,000.'
      },
      {
        id: 'rvt-age',
        min: 18,
        max: 85,
        integer: true,
        minMsg: 'Enter a whole-number current age between 18 and 85.',
        maxMsg: 'Enter a whole-number current age between 18 and 85.'
      },
      {
        id: 'rvt-ret-age',
        min: 19,
        max: 95,
        integer: true,
        minMsg: 'Enter a whole-number distribution age between 19 and 95.',
        maxMsg: 'Enter a whole-number distribution age between 19 and 95.'
      },
      {
        id: 'rvt-return',
        min: -30,
        max: 20,
        minMsg: 'Enter an expected annual return between -30% and 20%.',
        maxMsg: 'Enter an expected annual return between -30% and 20%.'
      },
      {
        id: 'rvt-cur-rate',
        min: 0,
        max: 50,
        minMsg: 'Enter a federal tax rate between 0% and 50%.',
        maxMsg: 'Enter a federal tax rate between 0% and 50%.'
      },
      {
        id: 'rvt-ret-rate',
        min: 0,
        max: 50,
        minMsg: 'Enter a federal tax rate between 0% and 50%.',
        maxMsg: 'Enter a federal tax rate between 0% and 50%.'
      },
      {
        id: 'rvt-state-rate',
        min: 0,
        max: 20,
        minMsg: 'Enter a state tax rate between 0% and 20%.',
        maxMsg: 'Enter a state tax rate between 0% and 20%.'
      },
      {
        id: 'rvt-magi',
        min: 0,
        max: 10000000,
        optional: true,
        minMsg: "MAGI can't be negative.",
        maxMsg: 'Enter a MAGI up to $10,000,000.'
      },
      {
        id: 'rmd-balance',
        min: 0,
        max: 50000000,
        minMsg: "Balance can't be negative.",
        maxMsg: 'Enter a balance up to $50,000,000.'
      },
      {
        id: 'rmd-age',
        min: 50,
        max: 120,
        integer: true,
        minMsg: 'Enter a whole-number age between 50 and 120.',
        maxMsg: 'Enter a whole-number age between 50 and 120.'
      },
      {
        id: 'rmd-birth-year',
        min: 1900,
        max: 2027,
        integer: true,
        minMsg: 'Enter a whole-number birth year between 1900 and 2027.',
        maxMsg: 'Enter a whole-number birth year between 1900 and 2027.'
      },
      {
        id: 'rmd-return',
        min: -30,
        max: 20,
        minMsg: 'Enter an expected return between -30% and 20%.',
        maxMsg: 'Enter an expected return between -30% and 20%.'
      },
      {
        id: 'rmd-tax-rate',
        min: 0,
        max: 55,
        minMsg: 'Enter an estimated tax rate between 0% and 55%.',
        maxMsg: 'Enter an estimated tax rate between 0% and 55%.'
      }
    ];

    VALIDATION_RULES.forEach(rule => {
      const input = document.getElementById(rule.id);
      if (!input) return;

      const baseDescribedBy = (input.getAttribute('aria-describedby') || '').trim();
      input.dataset.baseDescribedby = baseDescribedBy;

      const msgId = rule.id + '-error';
      const error = document.createElement('p');
      error.className = 'field-error';
      error.id = msgId;
      error.setAttribute('role', 'alert');
      const anchor = input.closest('.input-with-prefix') || input;
      anchor.insertAdjacentElement('afterend', error);

      const syncDescribedBy = (includeError) => {
        const ids = baseDescribedBy ? baseDescribedBy.split(/\s+/) : [];
        if (includeError && !ids.includes(msgId)) ids.push(msgId);
        if (ids.length) input.setAttribute('aria-describedby', ids.join(' '));
        else input.removeAttribute('aria-describedby');
      };

      const validate = () => {
        const raw = input.value.trim();
        const hasValue = raw !== '';
        const cleaned = raw.replace(/[$\u00A0\u202F\s]/g, '');
        const numStr = /^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned) ? cleaned.replace(/,/g, '') : cleaned;
        const num = /^[-+]?(\d+(\.\d+)?|\.\d+)$/.test(numStr) ? Number(numStr) : NaN;
        const dynamicMax = input.id === 'input-death-year' && input.getAttribute('max')
          ? Number(input.getAttribute('max'))
          : rule.max;
        const effectiveMax = Number.isFinite(dynamicMax) ? dynamicMax : rule.max;
        let msg = '';

        if (!hasValue && !rule.optional) msg = 'This field is required.';
        else if (!hasValue && rule.optional) msg = '';
        else if (!Number.isFinite(num)) msg = 'Enter a valid number.';
        else if (rule.integer && !Number.isInteger(num)) msg = 'Enter a whole number.';
        else if (num < rule.min) msg = rule.minMsg;
        else if (num > effectiveMax) {
          msg = input.id === 'input-death-year'
            ? `Enter an owner death year between ${rule.min} and ${effectiveMax}.`
            : rule.maxMsg;
        }

        const valid = msg === '';
        input.classList.toggle('invalid', !valid);
        if (valid) {
          input.removeAttribute('aria-invalid');
          syncDescribedBy(false);
          error.textContent = '';
          error.classList.remove('show');
        } else {
          input.setAttribute('aria-invalid', 'true');
          syncDescribedBy(true);
          error.textContent = msg;
          error.classList.add('show');
        }
        return valid;
      };

      input.addEventListener('blur', validate);
      input.addEventListener('input', () => {
        if (input.value.trim() !== '' || input.classList.contains('invalid')) validate();
      });
    });

    // -------------------------------------------------------------
    // 7. Cookie / Consent Banner
    // -------------------------------------------------------------
    const CONSENT_KEY = 'ira_consent_choice';
    const ONE_YEAR_SECS = 365 * 24 * 60 * 60;

    function getCookieDomain() {
      const hostname = window.location.hostname;
      if (!hostname || hostname === 'localhost' || hostname === '127.0.0.1' || /^(\d+\.){3}\d+$/.test(hostname)) return '';
      const parts = hostname.split('.');
      return parts.length >= 2 ? '; domain=.' + parts.slice(-2).join('.') : '';
    }

    function getStoredConsent() {
      try {
        const val = localStorage.getItem(CONSENT_KEY);
        if (val) return val;
      } catch (e) {}
      try {
        const cookies = document.cookie.split(';');
        for (let i = 0; i < cookies.length; i++) {
          const c = cookies[i].trim();
          if (c.indexOf(CONSENT_KEY + '=') === 0) return decodeURIComponent(c.substring(CONSENT_KEY.length + 1));
        }
      } catch (e) {}
      try {
        const val = sessionStorage.getItem(CONSENT_KEY);
        if (val) return val;
      } catch (e) {}
      return null;
    }

    function saveConsent(choice) {
      const val = choice || 'essential';
      try { localStorage.setItem(CONSENT_KEY, val); } catch (e) {}
      try {
        const secureStr = window.location.protocol === 'https:' ? '; Secure' : '';
        document.cookie = `${CONSENT_KEY}=${encodeURIComponent(val)}; path=/; max-age=${ONE_YEAR_SECS}; SameSite=Lax${getCookieDomain()}${secureStr}`;
      } catch (e) {}
      try { sessionStorage.setItem(CONSENT_KEY, val); } catch (e) {}
    }

    if (!getStoredConsent()) {
      const banner = document.createElement('aside');
      banner.className = 'consent-banner';
      banner.setAttribute('aria-label', 'Browser storage notice');
      banner.innerHTML = `
        <div class="consent-header">
          <p><strong>Local-only privacy:</strong> Financial inputs stay in memory and are never transmitted. Essential browser storage only saves your theme and this preference. <a href="/privacy.html" class="consent-policy-link">Privacy Policy</a>.</p>
        </div>
        <div class="consent-actions">
          <button type="button" class="btn btn-primary btn-sm" data-consent="accept">Got it</button>
          <button type="button" class="btn btn-outline btn-sm" data-consent="essential">Essential only</button>
        </div>
      `;
      const footer = document.querySelector('.site-footer');
      if (footer && footer.parentNode) {
        footer.parentNode.insertBefore(banner, footer);
      } else {
        document.body.appendChild(banner);
      }

      banner.querySelectorAll('[data-consent]').forEach(btn => {
        btn.addEventListener('click', () => {
          saveConsent(btn.getAttribute('data-consent'));
          banner.remove();
        });
      });

      const policyLink = banner.querySelector('.consent-policy-link');
      if (policyLink) policyLink.addEventListener('click', () => saveConsent('essential'));
    }

    // -------------------------------------------------------------
    // 7b. Contact page mailto fallback (moved out of inline script for strict CSP)
    // -------------------------------------------------------------
    const contactForm = document.getElementById('contact-form');
    if (contactForm) {
      contactForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!contactForm.checkValidity()) {
          contactForm.reportValidity();
          return;
        }
        const name = (document.getElementById('contact-name')?.value || '').trim();
        const email = (document.getElementById('contact-email')?.value || '').trim();
        const topicEl = document.getElementById('contact-subject');
        const topic = topicEl && topicEl.selectedIndex >= 0 ? topicEl.options[topicEl.selectedIndex].text : 'General inquiry';
        const message = (document.getElementById('contact-message')?.value || '').trim();

        const subject = `[IRACALCULATOR] ${topic} — ${name}`;
        const body = `Name: ${name}\nReply-To: ${email}\nTopic: ${topic}\n\n${message}`;
        const mailtoUrl = `mailto:contact@iracalculator.online?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

        const status = document.getElementById('contact-status');
        if (status) {
          status.textContent = '';
          status.appendChild(document.createTextNode('Your email draft is ready. If your email app did not open automatically, '));
          const link = document.createElement('a');
          link.href = mailtoUrl;
          link.textContent = 'click here to send it to contact@iracalculator.online';
          status.appendChild(link);
          status.appendChild(document.createTextNode('.'));
        }
        window.location.href = mailtoUrl;
      });
    }

    const copyBtn = document.getElementById('btn-copy-email');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        const addr = 'contact@iracalculator.online';
        const done = () => {
          copyBtn.textContent = 'Copied!';
          setTimeout(() => { copyBtn.textContent = 'Copy email'; }, 2000);
        };
        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(addr).then(done).catch(() => prompt('Copy email address:', addr));
        } else {
          prompt('Copy email address:', addr);
        }
      });
    }

    // -------------------------------------------------------------
    // 8. Sticky header elevation on scroll
    // -------------------------------------------------------------
    const siteHeader = document.querySelector('.site-header');
    if (siteHeader) {
      let ticking = false;
      const syncHeader = () => {
        siteHeader.classList.toggle('is-scrolled', window.scrollY > 8);
        ticking = false;
      };
      syncHeader();
      window.addEventListener('scroll', () => {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(syncHeader);
        }
      }, { passive: true });
    }
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
})();
