/**
 * Liberté（リベルテ）FC募集LP - インタラクション制御スクリプト
 */

document.addEventListener('DOMContentLoaded', () => {
  const header = document.querySelector('.site-header');
  const spMenuBtn = document.getElementById('sp-menu-btn');
  const spMenuClose = document.getElementById('sp-menu-close');
  const spMenuDrawer = document.getElementById('sp-menu-drawer');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const setMenuOpen = (open, restoreFocus = true) => {
    if (!spMenuDrawer || !spMenuBtn) return;
    spMenuDrawer.hidden = !open;
    spMenuDrawer.classList.toggle('hidden', !open);
    spMenuBtn.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('overflow-hidden', open);
    document.body.style.overflow = open ? 'hidden' : '';
    document.querySelectorAll('.site-header, main, footer, #floating-cta').forEach(element => {
      element.inert = open || (element.id === 'floating-cta' && element.style.opacity !== '1');
    });
    if (open) spMenuClose?.focus();
    else if (restoreFocus) spMenuBtn.focus();
  };

  // --- 1. スムーススクロール（ヘッダーの高さを考慮） ---
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function(e) {
      const targetId = this.getAttribute('href');
      if (!targetId || targetId === '#') return;
      
      const targetElement = document.querySelector(targetId);
      if (targetElement) {
        e.preventDefault();
        if (spMenuDrawer && !spMenuDrawer.hidden) setMenuOpen(false);
        const headerOffset = header?.getBoundingClientRect().height ?? 64;
        const elementPosition = targetElement.getBoundingClientRect().top;
        const offsetPosition = elementPosition + window.pageYOffset - headerOffset;

        window.scrollTo({
          top: offsetPosition,
          behavior: reducedMotion.matches ? 'instant' : 'smooth'
        });
      }
    });
  });

  // --- 2. モバイル用ハンバーガーメニュー開閉 ---
  if (spMenuBtn && spMenuDrawer) {
    spMenuBtn.addEventListener('click', () => setMenuOpen(spMenuDrawer.hidden));
    spMenuClose?.addEventListener('click', () => setMenuOpen(false));
    spMenuDrawer.addEventListener('click', event => {
      if (event.target === spMenuDrawer) setMenuOpen(false);
    });
    document.addEventListener('keydown', event => {
      if (spMenuDrawer.hidden) return;
      if (event.key === 'Escape') setMenuOpen(false);
      if (event.key === 'Tab') {
        const focusable = spMenuDrawer.querySelectorAll('a[href], button');
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });
    window.matchMedia('(min-width: 1024px)').addEventListener('change', event => {
      if (event.matches && !spMenuDrawer.hidden) setMenuOpen(false, false);
    });
  }

  // --- 3. アコーディオン開閉（FAQ・詳細情報） ---
  const accordionButtons = document.querySelectorAll('.accordion-btn');
  accordionButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const content = btn.nextElementSibling;
      const icon = btn.querySelector('.accordion-icon');
      const isExpanded = btn.getAttribute('aria-expanded') === 'true';

      btn.setAttribute('aria-expanded', !isExpanded);
      if (content) {
        content.classList.toggle('active');
      }
      if (icon) {
        icon.classList.toggle('rotated');
      }
    });
  });

  // --- 4. モバイル固定フッターCTAの表示制御 ---
  const floatingCta = document.getElementById('floating-cta');
  const contactSection = document.getElementById('contact-form-section');
  const heroSection = document.querySelector('.franchise-hero');

  if (floatingCta) {
    const updateFloatingCta = () => {
      const windowHeight = window.innerHeight;
      const headerHeight = header?.getBoundingClientRect().height ?? 64;
      const heroHasPassed = heroSection
        ? heroSection.getBoundingClientRect().bottom <= headerHeight
        : window.scrollY > 220;

      if (heroHasPassed) {
        if (contactSection) {
          const contactRect = contactSection.getBoundingClientRect();
          if (contactRect.top < windowHeight && contactRect.bottom > 0) {
            floatingCta.style.opacity = '0';
            floatingCta.style.pointerEvents = 'none';
            floatingCta.inert = true;
            return;
          }
        }
        floatingCta.style.opacity = '1';
        floatingCta.style.pointerEvents = 'auto';
        floatingCta.inert = spMenuDrawer ? !spMenuDrawer.hidden : false;
      } else {
        floatingCta.style.opacity = '0';
        floatingCta.style.pointerEvents = 'none';
        floatingCta.inert = true;
      }
    };
    window.addEventListener('scroll', updateFloatingCta, { passive: true });
    window.addEventListener('resize', updateFloatingCta);
    updateFloatingCta();
  }

});

// ==========================================================================
// 独自お問い合わせフォーム（Google Apps Script 連携）
// ==========================================================================
// ▼ Apps Script をウェブアプリとしてデプロイした後に発行されるURLを貼り付けてください
const GAS_ENDPOINT_URL = 'https://script.google.com/macros/s/AKfycbwxZDUxJJLyBDBUFlyTbQwMEcEva_MV6sUtzvB2hpO_hODQ8wniTau5ycjNrdJ0_Wk/exec';

document.addEventListener('DOMContentLoaded', () => {
  const wrap = document.getElementById('custom-contact-form');
  const form = document.getElementById('cf-form');
  if (!wrap || !form) return;

  const confirmPanel = document.getElementById('cf-confirm');
  const completePanel = document.getElementById('cf-complete');
  const confirmList = document.getElementById('cf-confirm-list');
  const errorSummary = document.getElementById('cf-error-summary');
  const submitError = document.getElementById('cf-submit-error');
  const backBtn = document.getElementById('cf-back-btn');
  const sendBtn = document.getElementById('cf-send-btn');
  const resetBtn = document.getElementById('cf-reset-btn');
  const zipInput = document.getElementById('cf-zip');
  const zipBtn = document.getElementById('cf-zip-search');
  const zipStatus = document.getElementById('cf-zip-status');
  const prefSelect = document.getElementById('cf-pref');
  const cityInput = document.getElementById('cf-city');
  const stepItems = wrap.querySelectorAll('[data-step-indicator]');

  let currentPayload = null;
  let isSubmitting = false;

  const normalizeDigits = (value) =>
    value.replace(/[０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)).replace(/[^0-9]/g, '');

  const scrollToFormTop = () => {
    const header = document.querySelector('.site-header');
    const offset = (header?.getBoundingClientRect().height ?? 72) + 16;
    const top = wrap.getBoundingClientRect().top + window.pageYOffset - offset;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  };

  const setStep = (step) => {
    wrap.dataset.step = step;
    form.hidden = step !== 'input';
    confirmPanel.hidden = step !== 'confirm';
    completePanel.hidden = step !== 'complete';

    const order = ['input', 'confirm', 'complete'];
    const currentIndex = order.indexOf(step);
    stepItems.forEach((item) => {
      const idx = order.indexOf(item.dataset.stepIndicator);
      item.classList.toggle('is-active', idx === currentIndex);
      item.classList.toggle('is-done', idx < currentIndex);
    });
  };

  const setFieldError = (name, message) => {
    const errEl = form.querySelector(`[data-error-for="${name}"]`);
    if (errEl) errEl.textContent = message || '';
    const field = form.elements[name];
    if (field && field.classList) {
      field.classList.toggle('is-invalid', Boolean(message));
    }
  };

  const clearAllErrors = () => {
    form.querySelectorAll('.cf-field-error').forEach(el => { el.textContent = ''; });
    form.querySelectorAll('.is-invalid').forEach(el => { el.classList.remove('is-invalid'); });
    errorSummary.hidden = true;
    errorSummary.textContent = '';
    submitError.hidden = true;
    submitError.textContent = '';
  };

  // --- 郵便番号から住所自動検索（ZipCloud API） ---
  if (zipBtn && zipInput) {
    zipBtn.addEventListener('click', async () => {
      const digits = normalizeDigits(zipInput.value);
      zipStatus.classList.remove('is-error');
      if (digits.length !== 7) {
        zipStatus.textContent = '郵便番号は7桁の数字で入力してください（例：1234567）。';
        zipStatus.classList.add('is-error');
        zipInput.focus();
        return;
      }
      zipInput.value = digits;
      zipBtn.disabled = true;
      zipStatus.textContent = '住所を検索しています…';
      try {
        const response = await fetch(`https://zipcloud.ibsnet.co.jp/api/search?zipcode=${encodeURIComponent(digits)}`);
        const json = await response.json();
        if (json && json.status === 200 && Array.isArray(json.results) && json.results.length > 0) {
          const r = json.results[0];
          if (prefSelect) prefSelect.value = r.address1 || '';
          if (cityInput) cityInput.value = `${r.address2 || ''}${r.address3 || ''}`;
          setFieldError('zip', '');
          setFieldError('pref', '');
          setFieldError('city', '');
          zipStatus.textContent = '住所を入力しました。番地以降をご記入ください。';
        } else {
          zipStatus.textContent = '該当する住所が見つかりませんでした。手動でご入力ください。';
          zipStatus.classList.add('is-error');
        }
      } catch {
        zipStatus.textContent = '住所検索に失敗しました。お手数ですが手動でご入力ください。';
        zipStatus.classList.add('is-error');
      } finally {
        zipBtn.disabled = false;
      }
    });
  }

  // --- 入力値収集＆バリデーション ---
  const collectAndValidate = () => {
    clearAllErrors();
    const getRadio = (name) => {
      const checked = form.querySelector(`input[name="${name}"]:checked`);
      return checked ? checked.value.trim() : '';
    };
    const getVal = (name) => (form.elements[name]?.value || '').trim();

    const payload = {
      website: getVal('website'),
      category: getRadio('category'),
      name: getVal('name'),
      kana: getVal('kana'),
      email: getVal('email'),
      tel: getVal('tel'),
      zip: normalizeDigits(getVal('zip')),
      pref: getVal('pref'),
      city: getVal('city'),
      street: getVal('street'),
      building: getVal('building'),
      inquiryType: getRadio('inquiryType'),
      message: getVal('message')
    };

    const errors = [];
    const requireCheck = (key, ok, msg, focusEl) => {
      if (!ok) {
        setFieldError(key, msg);
        errors.push({ msg, focusEl });
      }
    };

    requireCheck('category', Boolean(payload.category), '種別を選択してください。', form.querySelector('input[name="category"]'));
    requireCheck('name', Boolean(payload.name), '氏名を入力してください。', form.elements.name);
    requireCheck('kana', Boolean(payload.kana), '氏名（フリガナ）を入力してください。', form.elements.kana);
    requireCheck('email', /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email), '正しい形式のメールアドレスを入力してください。', form.elements.email);
    requireCheck('tel', normalizeDigits(payload.tel).length >= 9, '電話番号を正しく入力してください。', form.elements.tel);
    requireCheck('zip', payload.zip.length === 7, '郵便番号は7桁の数字で入力してください。', form.elements.zip);
    requireCheck('pref', Boolean(payload.pref), '都道府県を選択してください。', form.elements.pref);
    requireCheck('city', Boolean(payload.city), '市区町村を入力してください。', form.elements.city);
    requireCheck('street', Boolean(payload.street), '番地を入力してください。', form.elements.street);
    requireCheck('inquiryType', Boolean(payload.inquiryType), 'お問い合わせ内容を選択してください。', form.querySelector('input[name="inquiryType"]'));

    if (errors.length > 0) {
      errorSummary.textContent = `未入力または入力内容に誤りのある項目が ${errors.length} 件あります。赤字の箇所をご確認ください。`;
      errorSummary.hidden = false;
      errors[0].focusEl?.focus();
      return null;
    }

    if (zipInput) zipInput.value = payload.zip;
    return payload;
  };

  const renderConfirm = (data) => {
    confirmList.textContent = '';
    const fullAddress = [
      data.zip ? `〒${data.zip}` : '',
      `${data.pref}${data.city}${data.street}`,
      data.building
    ].filter(Boolean).join('\n');

    const rows = [
      ['種別', data.category],
      ['氏名', data.name],
      ['氏名（フリガナ）', data.kana],
      ['メールアドレス', data.email],
      ['電話番号', data.tel],
      ['住所', fullAddress],
      ['お問い合わせ内容', data.inquiryType],
      ['ご相談内容', data.message || '（未入力）']
    ];

    rows.forEach(([label, value]) => {
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = label;
      dd.textContent = value;
      row.appendChild(dt);
      row.appendChild(dd);
      confirmList.appendChild(row);
    });
  };

  // --- ステップ1 → ステップ2（確認画面へ） ---
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const payload = collectAndValidate();
    if (!payload) return;
    currentPayload = payload;
    renderConfirm(payload);
    setStep('confirm');
    scrollToFormTop();
  });

  // --- ステップ2 → ステップ1（修正へ戻る） ---
  backBtn?.addEventListener('click', () => {
    submitError.hidden = true;
    setStep('input');
    scrollToFormTop();
  });

  // --- ステップ2 → 送信（GASへPOST） → ステップ3 ---
  sendBtn?.addEventListener('click', async () => {
    if (isSubmitting || !currentPayload) return;
    submitError.hidden = true;
    submitError.textContent = '';

    if (!GAS_ENDPOINT_URL || GAS_ENDPOINT_URL === 'YOUR_GAS_WEB_APP_URL') {
      submitError.textContent = '送信先URL（GAS_ENDPOINT_URL）がまだ設定されていません。Google Apps Script をデプロイ後、script.js の GAS_ENDPOINT_URL にURLを設定してください。';
      submitError.hidden = false;
      return;
    }

    isSubmitting = true;
    const defaultLabel = sendBtn.textContent;
    sendBtn.disabled = true;
    sendBtn.textContent = '送信しています…';

    try {
      const response = await fetch(GAS_ENDPOINT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(currentPayload)
      });

      const text = await response.text();
      let result = null;
      try {
        result = JSON.parse(text);
      } catch {
        // テキスト応答のみでもHTTP 2xxなら成功とみなす
      }

      if (!response.ok || (result && result.status === 'error')) {
        throw new Error(result?.message || '送信に失敗しました。');
      }

      form.reset();
      if (zipStatus) zipStatus.textContent = '';
      currentPayload = null;
      setStep('complete');
      scrollToFormTop();
    } catch {
      submitError.textContent = '送信中にエラーが発生しました。時間をおいて再度お試しいただくか、下のLINEよりご連絡ください。';
      submitError.hidden = false;
    } finally {
      isSubmitting = false;
      sendBtn.disabled = false;
      sendBtn.textContent = defaultLabel;
    }
  });

  // --- 完了画面からフォームへ戻る ---
  resetBtn?.addEventListener('click', () => {
    clearAllErrors();
    setStep('input');
    scrollToFormTop();
  });
});

