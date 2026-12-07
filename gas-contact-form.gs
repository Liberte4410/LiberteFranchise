/**
 * Liberté（リベルテ）FC募集LP お問い合わせフォーム用 Google Apps Script
 *
 * 【設定手順】
 * 1. Googleスプレッドシートを新規作成する
 * 2. メニュー「拡張機能」→「Apps Script」を開く
 * 3. このファイルの中身をすべて貼り付けて保存する
 * 4. 右上「デプロイ」→「新しいデプロイ」→ 種類「ウェブアプリ」を選択
 *    - 次のユーザーとして実行：自分
 *    - アクセスできるユーザー：全員
 * 5. 「デプロイ」を押し、発行されたウェブアプリURL（.../exec）を
 *    script.js の GAS_ENDPOINT_URL に貼り付ける
 *
 * 【本番メールアドレスへの切り替え】
 * 下の ADMIN_EMAIL と REPLY_TO_EMAIL を 'info@4410-corp.jp' に書き換え、
 * Apps Script の「デプロイ」→「デプロイを管理」→ 鉛筆アイコン →
 * バージョン「新バージョン」を選んで「デプロイ」してください（URLは変わりません）。
 */

// ▼ テスト用アドレス（本番時に 'info@4410-corp.jp' へ変更）
const ADMIN_EMAIL = 'marina_tanaka_0515@yahoo.co.jp';
const REPLY_TO_EMAIL = 'marina_tanaka_0515@yahoo.co.jp';
const SENDER_NAME = 'Liberté（リベルテ）FC本部';

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return createJsonResponse({ status: 'error', message: '送信データが空です。' });
    }

    const data = JSON.parse(e.postData.contents);

    // スパム対策（ハニーポット項目に値が入っていれば何もせず正常終了を返す）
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

    // 1. 管理者（テスト先／本番先）へ通知メール送信
    MailApp.sendEmail({
      to: ADMIN_EMAIL,
      replyTo: data.email || REPLY_TO_EMAIL,
      name: SENDER_NAME,
      subject: `【Liberté FC】お問い合わせがありました（${data.name}様 / ${data.inquiryType}）`,
      body: [
        'Liberté FC募集LPのフォームより、新しいお問い合わせがありました。',
        '',
        '────────────────────────',
        detailBlock,
        '────────────────────────',
        '',
        '※このメールにそのまま返信すると、お問い合わせ者様へ返信できます。'
      ].join('\n')
    });

    // 2. お問い合わせ者様へ自動返信メール送信
    // ※GASの仕様上、実際の差出人アドレスはデプロイしたGoogleアカウントになりますが、
    //   差出人名と返信先（replyTo）に上記の値を設定しています。
    if (data.email) {
      MailApp.sendEmail({
        to: data.email,
        replyTo: REPLY_TO_EMAIL,
        name: SENDER_NAME,
        subject: '【Liberté（リベルテ）】お問い合わせありがとうございます',
        body: [
          `${data.name} 様`,
          '',
          'この度は Liberté（リベルテ）フランチャイズ加盟募集にお問い合わせいただき、誠にありがとうございます。',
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
        ].join('\n')
      });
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
