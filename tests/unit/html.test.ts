import assert from 'node:assert/strict';
import { test } from 'node:test';
import { html } from '../../src/ui/html.ts';

test('html escapa toda interpolação, em texto e em atributo', () => {
  const valor = `<script>"a" & 'b'</script>`;
  assert.equal(
    String(html`<p title="${valor}">${valor}</p>`),
    '<p title="&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/script&gt;">&lt;script&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/script&gt;</p>',
  );
});

test('html aninha trechos e listas sem escapar duas vezes, e escapa texto dentro de lista', () => {
  assert.equal(
    String(html`<ul>${['a', '<b>'].map((i) => html`<li>${i}</li>`)}</ul>`),
    '<ul><li>a</li><li>&lt;b&gt;</li></ul>',
  );
  assert.equal(String(html`${['<i>']}`), '&lt;i&gt;');
});

test('html omite null, undefined e false, mas mostra zero', () => {
  assert.equal(String(html`[${null}${undefined}${false}${0}]`), '[0]');
});
