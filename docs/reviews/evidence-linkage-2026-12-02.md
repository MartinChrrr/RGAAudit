# Revue de la liaison preuves–décisions–exports — 2 décembre 2026

## Périmètre et état

Lot suivi dans [l’issue #57](https://github.com/MartinChrrr/RGAAudit/issues/57).
Il traite les ruptures entre les preuves candidates déjà collectées, leur
critère, la décision humaine et les rapports HTML/PDF. Il comprend les preuves
d’annexes, les cibles de décision propres au contexte et au clavier des
parcours, ainsi que le rattachement de la transition `Tab`/`Shift+Tab` au
critère 12.8.

Ce lot ne redéfinit pas les compteurs historiques de couverture, n’ajoute pas
de collecteur pour 3.3 ou 10.14 et ne déclare pas les critères conformes à la
place de l’auditeur. Le
[rapport initial de couverture](../../coverage-review-2026-12-02.md)
reste un instantané antérieur aux corrections.

Les tests automatisés, les revues ciblées, les parcours manuels de revue et
la vérification visuelle ciblée du PDF sont terminés. La vérification réelle
de la régénération du cache PDF après les décisions de parcours est également
réussie.

## Vérifications automatisées

Exécutées par le flux principal sur le patch :

- Suite racine `npm test` : **426 tests réussis** — CLI 5, core 245,
  serveur 90, interface 86.
- TypeScript sans émission : packages core, server et web réussis.
- Régressions ciblées : preuves candidates reliées à la revue sans verdict
  implicite, décisions de parcours sur leurs propres preuves, compatibilité
  des indices historiques, rédaction des URL publiques, transmission de la
  revue aux exports et invalidation du cache PDF après modification des
  preuves, décisions ou historiques.

Ces tests ne constituent pas une exécution exhaustive des tests officiels
sur les 106 critères, ni une validation d’accessibilité du PDF.

## Revues des agents

Les revues architecture et accessibilité ciblées sur le patch n’ont identifié
aucun défaut introduit de sévérité P1 ou P2. Ce résultat porte sur le périmètre
examiné ; il ne constitue pas un audit complet de l’application ni une
attestation de conformité.

## Vérifications manuelles

Environnement : application locale avec données de fixture isolées dans un
répertoire temporaire, sans modification de données réelles d’audit ni action
sur un site externe. Le parcours de preuves contexte/clavier a été examiné
dans une fenêtre de 1 280 × 720 pixels.

| Parcours | Résultat et preuve |
|---|---|
| Ouvrir la preuve candidate RGAA 1.4 au clavier | PASS : preuve accessible, détails de l’état observé et limites consultables |
| Enregistrer une décision humaine | PASS : décision `Non conforme` enregistrée, distincte du signal candidat |
| Réviser cette décision | PASS : décision courante `Non applicable`, ancienne décision conservée dans l’historique |
| Retrouver l’élément dans l’annexe | PASS : navigation vers l’annexe depuis la revue du critère |
| Exporter le rapport HTML | PASS : décision courante, historique, source, état candidat et position de l’élément présents |
| Décider sur la preuve de contexte 7.5 | PASS : statut initial `Non testé`, puis `Conforme`, puis `Non conforme` ; historique conservé après rechargement |
| Décider sur la preuve de clavier 12.8 | PASS : preuve distincte, statut initial `Non testé`, puis `Conforme` ; commentaire et décision persistants |
| Préserver les preuves DOM de l’étape | PASS : les preuves 8.7 et 11.9 restent inchangées après ces décisions |
| Enregistrer au clavier dans la revue de parcours | PASS : message avec `role=status`, focus du groupe de preuve, tabulation sélection → commentaire → enregistrement avec focus visible |
| Examiner la console du parcours | PASS : aucun avertissement ni erreur relevés pendant ce scénario ciblé |
| Générer le PDF réel et lire son contenu | PASS : fichier de 34 pages produit par l’API ; extraction texte confirmant source, état, preuve, décision et historique |
| Examiner visuellement le PDF généré | PASS ciblé : pages 26 et 27 rendues avec Poppler puis inspectées ; contenu lisible sans coupure ni chevauchement observés sur ces pages |
| Régénérer le PDF après modification d’une décision de parcours | PASS : deux fichiers `evidence-review-v3` d’empreintes distinctes générés avant/après les décisions ; le second contient 7.5 `Non conforme`, son ancienne décision `Conforme` et 12.8 `Conforme` |

Les validations manuelles de ce tableau sont celles transmises par le flux
principal et le testeur manuel. La capture de preuve du parcours est
conservée temporairement dans
`/tmp/rgaaudit-journey-evidence-manual-20261202.png` ; elle n’est pas versionnée.

## Limites et validations humaines restantes

- Restitution avec NVDA ou VoiceOver : **TEST HUMAIN REQUIS**, non exécuté.
- Reflow à 320 pixels et zoom : **À CONFIRMER**, non vérifiés dans cette revue.
- Qualité de l’ordre de tabulation complet, pertinence des alternatives,
  restitution des changements de contexte et conformité des documents :
  toujours sous la responsabilité de l’auditeur.
- Une transition `Tab` observée ne prouve pas l’ordre de tabulation de toute
  la page. Les états `observed`, `missing` et `not_applicable` restent des
  états de collecte, pas des décisions de conformité.
- Le PDF exporté reste un instantané ; sa présence et sa fidélité visuelle
  ne suffisent pas à établir son accessibilité. Seules les pages 26 et 27 de
  la nouvelle section ont fait l’objet de l’inspection visuelle, pas
  l’intégralité des 34 pages.
