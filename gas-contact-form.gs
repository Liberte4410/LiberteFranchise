/**
 * Liberté（リベルテ）FC募集LP お問い合わせフォーム用 Google Apps Script
 *
 * 【From（送信元）を info@4410-corp.jp にするための事前設定】
 * 1. このGASを動かしているGmail（nsiwamoto@gmail.com）をブラウザで開く
 * 2. 右上の歯車アイコン →「すべての設定を表示」→「アカウントとインポート」タブを開く
 * 3. 「名前：」欄の「他のメールアドレスを追加」をクリック
 * 4. info@4410-corp.jp とSMTPサーバー情報（メールサーバー・ID・パスワード）を入力して認証完了させる
 *    ※認証が完了すると、下のコードが自動で From: info@4410-corp.jp を使って送信します。
 *    ※未設定のままでもエラーにならないよう、自動で通常送信にフォールバックします。
 *
 * 【コード更新時の反映手順（URLを変えない方法）】
 * 1. Apps Script でこのコードを貼り付けて保存（Ctrl + S）
 * 2. 右上「デプロイ」→「デプロイを管理」をクリック
 * 3. 右上の鉛筆アイコン（編集）をクリック
 * 4. バージョンを「新バージョン」に変更して「デプロイ」をクリック
 *    ※初回のみ GmailApp の権限承認画面が出るので「詳細」→「移動」→「許可」で進めてください。
 *    ※URLは変わらないため script.js の修正は不要です。
 */

const ADMIN_EMAIL = 'info@4410-corp.jp';
const FROM_EMAIL = 'info@4410-corp.jp';
const REPLY_TO_EMAIL = 'info@4410-corp.jp';
const SENDER_NAME = 'Liberté（リベルテ）FC本部';

function sendMailSmart(to, subject, body, replyTo) {
  const options = {
    name: SENDER_NAME,
    replyTo: replyTo || REPLY_TO_EMAIL
  };

  // Gmail の「他のメールアドレス（エイリアス）」に登録されていれば From に指定
  const aliases = GmailApp.getAliases();
  const matchedAlias = aliases.find(
    (a) => a.toLowerCase() === FROM_EMAIL.toLowerCase()
  );
  if (matchedAlias) {
    options.from = matchedAlias;
  }

  GmailApp.sendEmail(to, subject, body, options);
}

/**
 * 動作確認用（エディタ上から「testCheckAlias」を選んで「実行」）
 * ・GmailApp の権限承認を事前に済ませる
 * ・info@4410-corp.jp がエイリアスとして認識されているかログで確認する
 */
function testCheckAlias() {
  const aliases = GmailApp.getAliases();
  Logger.log('登録済みエイリアス一覧: ' + JSON.stringify(aliases));
  const ok = aliases.some((a) => a.toLowerCase() === FROM_EMAIL.toLowerCase());
  Logger.log(
    ok
      ? `OK: ${FROM_EMAIL} を From として送信できます。`
      : `NG: ${FROM_EMAIL} が見つかりません。Gmail の「他のメールアドレスを追加」の認証を完了してください。`
  );
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return createJsonResponse({ status: 'error', message: '送信データが空です。' });
    }

    const data = JSON.parse(e.postData.contents);

    // スパム対策（ハニーポット）
    if (data.website) {
      return createJsonResponse({ status: 'ok' });
    }

    // 必須チェック
    if (!data.category || !data.name || !data.kana || !data.email || !data.tel || !data.inquiryType) {
      return createJsonResponse({ status: 'error', message: '必須項目が入力されていません。' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheets()[0];

    // 1行目が空ならヘッダー行を自動作成
    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        '受信日時',
        '種別',
        '氏名',
        '氏名（フリガナ）',
        'メールアドレス',
        '電話番号',
        '郵便番号',
        '都道府県',
        '市区町村',
        '番地',
        '建物名',
        'お問い合わせ内容',
        'ご相談内容'
      ]);
    }

    const now = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy/MM/dd HH:mm:ss');

    // スプレッドシートに記録
    sheet.appendRow([
      now,
      data.category || '',
      data.name || '',
      data.kana || '',
      data.email || '',
      data.tel || '',
      data.zip || '',
      data.pref || '',
      data.city || '',
      data.street || '',
      data.building || '',
      data.inquiryType || '',
      data.message || ''
    ]);

    const fullAddress = [
      data.zip ? `〒${data.zip}` : '',
      `${data.pref || ''}${data.city || ''}${data.street || ''}`,
      data.building || ''
    ].filter(Boolean).join(' ');

    const detailBlock = [
      `■ 受信日時：${now}`,
      `■ 種別：${data.category || ''}`,
      `■ 氏名：${data.name || ''}`,
      `■ 氏名（フリガナ）：${data.kana || ''}`,
      `■ メールアドレス：${data.email || ''}`,
      `■ 電話番号：${data.tel || ''}`,
      `■ 住所：${fullAddress}`,
      `■ お問い合わせ内容：${data.inquiryType || ''}`,
      `■ ご相談内容：\n${data.message ? data.message : '（未入力）'}`
    ].join('\n');

    // 1. 管理者（info@4410-corp.jp）へ通知メール送信
    sendMailSmart(
      ADMIN_EMAIL,
      `【Liberté FC】お問い合わせがありました（${data.name}様 / ${data.inquiryType}）`,
      [
        'Liberté FC募集LPのフォームより、新しいお問い合わせがありました。',
        '',
        '────────────────────────',
        detailBlock,
        '────────────────────────',
        '',
        '※このメールにそのまま返信すると、お問い合わせ者様へ返信できます。'
      ].join('\n'),
      data.email || REPLY_TO_EMAIL
    );

    // 2. お問い合わせ者様へ自動返信メール送信
    if (data.email) {
      sendMailSmart(
        data.email,
        '【Liberté（リベルテ）】お問い合わせありがとうございます',
        [
          `${data.name} 様`,
          '',
          'この度は Liberté（リベルテ）フランチャイズ加盟募集に',
          'お問い合わせいただき、誠にありがとうございます。',
          '以下の内容でお問い合わせを受け付けいたしました。',
          '内容を確認のうえ、担当者より順次ご連絡いたします。',
          '',
          '────────────────────────',
          detailBlock,
          '────────────────────────',
          '',
          '※本メールにお心当たりがない場合は、お手数ですが下記までご連絡ください。',
          '',
          '────────────────────────',
          'Liberté（リベルテ）フランチャイズ本部',
          '株式会社ViliV / 株式会社4410',
          '〒910-0814 福井県福井市高木中央2-2810 高山ビル2-A',
          `Email: ${REPLY_TO_EMAIL}`,
          '────────────────────────'
        ].join('\n'),
        REPLY_TO_EMAIL
      );
    }

    return createJsonResponse({ status: 'ok' });
  } catch (err) {
    return createJsonResponse({
      status: 'error',
      message: err && err.message ? err.message : String(err)
    });
  }
}

function createJsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
