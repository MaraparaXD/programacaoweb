-- Concede ao perfil logístico a criação de cargas, necessária ao fluxo da rotina 901.
INSERT OR IGNORE INTO perfil_permissoes(perfil_id,permissao_id,permitido)
SELECT p.id,pm.id,1 FROM perfis p JOIN rotinas r ON r.codigo=901
JOIN permissoes pm ON pm.rotina_id=r.id AND pm.acao='criar'
WHERE p.codigo='logistica';
