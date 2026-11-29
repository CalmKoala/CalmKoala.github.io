<?xml version="1.0" encoding="utf-8"?>
<xsl:stylesheet version="1.0"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  xmlns:atom="http://www.w3.org/2005/Atom"
  exclude-result-prefixes="atom">
  <xsl:output method="html" version="1.0" encoding="UTF-8" indent="yes"/>

  <xsl:template match="/atom:feed">
    <html lang="zh-TW">
      <head>
        <meta charset="utf-8"/>
        <meta name="viewport" content="width=device-width, initial-scale=1"/>
        <title><xsl:value-of select="atom:title"/> · RSS 訂閱</title>
        <style>
          :root {
            --bg: #f8f7f4;
            --surface: #f0eee8;
            --text: #1f2428;
            --muted: #6e767e;
            --border: #dddad0;
            --accent: #2a645b;
          }
          @media (prefers-color-scheme: dark) {
            :root {
              --bg: #111618;
              --surface: #182022;
              --text: #e4e6e3;
              --muted: #828e8a;
              --border: #263135;
              --accent: #66b9a8;
            }
          }
          * { box-sizing: border-box; }
          body {
            margin: 0;
            background: var(--bg);
            color: var(--text);
            font-family: 'PingFang TC', 'Noto Sans TC', -apple-system, BlinkMacSystemFont, sans-serif;
            line-height: 1.7;
          }
          .wrap {
            max-width: 760px;
            margin: 0 auto;
            padding: 36px 24px 64px;
            border-top: 3px solid var(--accent);
          }
          .top-link {
            display: inline-block;
            font-size: 0.88rem;
            color: var(--accent);
            text-decoration: none;
            margin-bottom: 16px;
          }
          .top-link:hover { text-decoration: underline; }
          h1 {
            margin: 0 0 8px;
            font-size: 1.8rem;
            letter-spacing: -0.02em;
          }
          .desc {
            margin: 0 0 20px;
            color: var(--muted);
            font-size: 0.96rem;
          }
          .box {
            padding: 16px 18px;
            border-radius: 4px;
            border: 1px solid var(--border);
            border-left: 3px solid var(--accent);
            background: var(--surface);
            margin-bottom: 28px;
            font-size: 0.92rem;
          }
          .url-row {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 10px;
            margin-top: 10px;
          }
          code {
            padding: 4px 8px;
            border-radius: 4px;
            background: var(--bg);
            border: 1px solid var(--border);
            font-family: ui-monospace, Menlo, Consolas, monospace;
            font-size: 0.85rem;
            word-break: break-all;
          }
          button {
            padding: 5px 12px;
            border-radius: 4px;
            border: 1px solid var(--accent);
            background: var(--accent);
            color: #fff;
            font-family: inherit;
            font-size: 0.84rem;
            font-weight: 600;
            cursor: pointer;
          }
          h2 {
            font-size: 1.05rem;
            padding-bottom: 8px;
            border-bottom: 1px solid var(--border);
            margin: 0 0 8px;
          }
          .entry {
            padding: 16px 0;
            border-bottom: 1px solid var(--border);
          }
          .entry-date {
            font-family: ui-monospace, Menlo, Consolas, monospace;
            font-size: 0.8rem;
            color: var(--muted);
          }
          .entry-title {
            display: block;
            margin: 3px 0 4px;
            font-size: 1.1rem;
            font-weight: 700;
            color: var(--text);
            text-decoration: none;
          }
          .entry-title:hover { color: var(--accent); text-decoration: underline; }
          .entry-sum {
            margin: 0;
            font-size: 0.9rem;
            color: var(--muted);
          }
        </style>
      </head>
      <body>
        <div class="wrap">
          <a class="top-link" href="/">← 回到 <xsl:value-of select="atom:title"/></a>
          <h1><xsl:value-of select="atom:title"/> — RSS / Atom 訂閱</h1>
          <p class="desc"><xsl:value-of select="atom:subtitle"/></p>

          <div class="box">
            這是一份 Atom RSS Feed。把下方網址貼進 Feedly、Inoreader、NetNewsWire 或任何 RSS 閱讀器，就能在有新文章時自動收到更新：
            <div class="url-row">
              <code id="feed-url"><xsl:value-of select="atom:link[@rel='self']/@href"/></code>
              <button type="button" id="copy-feed">複製訂閱網址</button>
            </div>
          </div>

          <h2>最近文章</h2>
          <xsl:for-each select="atom:entry">
            <div class="entry">
              <div class="entry-date">
                <xsl:value-of select="substring(atom:published, 1, 10)"/>
              </div>
              <a class="entry-title">
                <xsl:attribute name="href">
                  <xsl:value-of select="atom:link/@href"/>
                </xsl:attribute>
                <xsl:value-of select="atom:title"/>
              </a>
              <xsl:if test="atom:summary">
                <p class="entry-sum"><xsl:value-of select="atom:summary"/></p>
              </xsl:if>
            </div>
          </xsl:for-each>
        </div>
        <script><![CDATA[
          (() => {
            const btn = document.getElementById('copy-feed');
            const code = document.getElementById('feed-url');
            if (!btn || !code) return;
            btn.addEventListener('click', async () => {
              const url = code.textContent.trim() || location.href;
              try { await navigator.clipboard.writeText(url); } catch {}
              const prev = btn.textContent;
              btn.textContent = '已複製 ✓';
              setTimeout(() => { btn.textContent = prev; }, 1800);
            });
          })();
        ]]></script>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
