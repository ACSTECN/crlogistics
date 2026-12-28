/* Config pública do Supabase — preenchida pelo build.py a partir do config.json.
   A chave "publishable" (antiga "anon") é pública por natureza: ela vai no navegador
   de qualquer visitante. Quem protege os dados é o RLS configurado no Supabase. */
window.CRL = {
  supabaseUrl: "{{SUPABASE_URL}}",
  supabaseKey: "{{SUPABASE_KEY}}"
};
