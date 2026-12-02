# Liaison des preuves candidates, de la revue humaine et des exports

## Objectif

Rendre utilisables les preuves déjà collectées jusqu’à la décision humaine et
au rapport, sans ajouter de collecteur ni élargir la couverture automatique.
Une preuve candidate n’est jamais un verdict de conformité.

## Preuves des annexes

Les preuves structurées des images spécialisées, titres de cadres, médias et
documents sont associées au critère de la page dans l’espace de revue. Elles
conservent leur source, leur sélecteur, la position de l’élément, les constats,
les limites et les contrôles humains attendus. La navigation vers l’annexe
permet de retrouver le contexte de l’élément, y compris si plusieurs éléments
partagent un sélecteur.

Les états de collecte restent distincts des statuts humains : `observed`
signifie qu’un signal candidat a été observé ; `missing`, qu’il n’a pas été
observé ; `not_applicable`, qu’il est hors du périmètre de cette collecte. Ils
ne définissent jamais les statuts humains `conforme`, `non conforme` ou `non
applicable`. La décision courante du critère reste celle de l’auditeur.

Les anciennes sessions qui ne contiennent pas ces preuves structurées restent
lisibles : l’application n’invente pas de preuve absente ni de verdict.

## Preuves des parcours

Les observations de contexte et de clavier possèdent leur propre preuve et
leurs critères associés. Une observation à l’échelle de la page reste
identifiée comme telle ; elle n’est pas attribuée arbitrairement au premier
élément DOM de l’étape. Une décision par preuve peut donc être enregistrée même
lorsque l’étape ne contient pas de preuve DOM.

Les transitions `Tab` et `Shift+Tab` enregistrées par une action `press` sont
des preuves candidates du critère 12.8. Elles ne constituent pas une analyse
exhaustive de l’ordre de tabulation : le parcours complet et les technologies
d’assistance nécessitent toujours une vérification humaine.

Les preuves ajoutées aux anciennes exécutions sont placées après les preuves
existantes. Leurs positions et les décisions antérieures restent stables. Une
décision de parcours reste attachée à sa preuve, sans remplacer la décision
globale du critère de page.

## HTML, PDF et confidentialité

Les exports reçoivent uniquement la représentation publique de la revue. Ils
conservent les preuves candidates, la décision courante, les commentaires et
l’historique des décisions remplacées. Les identifiants publics de page
permettent de distinguer des pages dont les URL expurgées se ressemblent ; les
paramètres de requête ne sont pas exposés.

Le cache PDF tient compte des preuves, des décisions et de leur historique,
ainsi que de l’annexe de parcours. Une modification entraîne une nouvelle
version lors du prochain téléchargement. L’horodatage de génération de l’annexe
de parcours, recalculé à chaque requête, n’invalide pas à lui seul le cache.
Les PDF déjà téléchargés restent des instantanés ; leur accessibilité doit
toujours être vérifiée séparément.

## Vérification

Les tests couvrent le raccordement des preuves à la revue, la conservation de
la décision humaine, les cibles de décision de parcours, la compatibilité des
anciennes exécutions, la transmission de la revue publique aux exports et
l’invalidation du cache PDF lors d’une modification de preuve, de décision ou
d’historique. La restitution par une technologie d’assistance reste un test
humain nécessaire.
