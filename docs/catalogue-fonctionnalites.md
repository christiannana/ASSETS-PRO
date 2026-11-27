# Assets Pro — Catalogue des fonctionnalités

Liste des fonctionnalités du logiciel de gestion du patrimoine et des campagnes d’inventaire.

Ce catalogue détaille le cadrage `docs/cadrage-fonctionnel-patrimoine-et-inventaire.md`. Chaque entrée dit ce que la fonctionnalité permet, puis ce qu’elle implique : de quoi elle dépend, qui elle engage, et ce qu’elle oblige à tenir dans la durée.

Les identifiants (A01, F08, J04…) servent de langage commun. En réunion, on retient ou on reporte un identifiant, on ne redécrit pas la fonction.

Le lot indiqué est celui du cadrage. Il dit quand la fonctionnalité devient utile, pas une estimation de charge.

| Lot | Intention |
| --- | --- |
| 1 | Socle : qui se connecte, quels lieux existent |
| 2 | Biens, mouvements, import du fichier actuel |
| 3 | Première campagne : préparer, lancer, constater, clôturer simplement |
| 4 | Écarts et décisions |
| 5 | Terrain réel : hors connexion, étiquettes, plusieurs sites |
| 6 | Pilotage dans la durée |
| 7 | Complétude : occupation, baux, documents, finance |

Canaux : **Web** = administration, **Mobile** = application terrain, **Web et mobile** = les deux, avec la même règle.

---

## Vue d’ensemble

| Domaine | Identifiants | Rôle |
| --- | --- | --- |
| A. Accès et gouvernance | A01–A10 | Comptes, droits, audit, paramètres, notifications |
| B. Lieux | B01–B12 | Sociétés, sites, bâtiments, niveaux, locaux |
| C. Biens | C01–C12 | Fiches, nomenclatures, recherche, valeur |
| D. Mouvements | D01–D07 | Ce qui change entre deux campagnes |
| E. Étiquettes | E01–E06 | Codes, impression, lecture |
| F. Préparation de campagne | F01–F17 | Périmètre, photo, missions, consigne |
| G. Lancement | G01–G07 | Feu vert et ouverture du terrain |
| H. Exécution terrain | H01–H16 | Constats sur le mobile |
| I. Pilotage de campagne | I01–I08 | Suivre et ajuster pendant l’opération |
| J. Écarts et décisions | J01–J12 | Qualifier et décider |
| K. Clôture | K01–K10 | Procès-verbal, verrou, mémoire |
| L. Occupation | L01–L06 | Qui utilise les locaux |
| M. Documents | M01–M05 | Pièces, plans, échéances |
| N. Baux et mises à disposition | N01–N05 | Contrats d’occupation |
| O. Exploitation courante | O01–O03 | Signalements entre deux inventaires |
| P. Échanges de données | P01–P07 | Imports, exports, lien finance |
| Q. Pilotage permanent | Q01–Q07 | Tableaux de bord hors campagne |
| R. Espace détenteur | R01–R04 | Déclarations des services occupants |
| S. Contrôle | S01–S03 | Revue, échantillon, audit |

157 fonctionnalités. Les sections suivantes les décrivent une par une.

---

## A. Accès et gouvernance

### A01. Connexion nominative

**Canal :** Web et mobile. **Lot :** 1.

Chaque personne entre avec son propre compte d’entreprise. Le logiciel attribue chaque gel, chaque lancement, chaque constat et chaque signature à ce compte.

**Implications**

- Le procès-verbal n’a de valeur de contrôle que si l’auteur d’un constat est une personne identifiable. Les prestataires reçoivent un compte personnel, à date de fin.
- Le raccordement à l’annuaire de l’entreprise (SSO) se décide avant le lot 1. Il conditionne les comptes, les départs et les mots de passe.
- Un agent qui change de société ou quitte l’entreprise perd l’accès. Ses constats passés restent à son nom.

### A02. Annuaire des utilisateurs

**Canal :** Web. **Lot :** 1.

L’administrateur crée, désactive et retrouve les comptes : identité, société d’appartenance, coordonnées utiles aux relances, statut actif ou inactif.

**Implications**

- Désactiver un compte coupe les prochaines connexions et conserve l’historique. On n’efface pas un agent qui a déjà signé des missions.
- L’annuaire métier d’Assets Pro peut être plus court que l’annuaire général : seuls entrent les patrimoines, les chefs de campagne, les superviseurs, les agents, les responsables de site, la finance et l’audit.
- Les relances de campagne (I03) s’adressent à ces comptes. Une fiche sans moyen de contact rend la relance manuelle.

### A03. Rôles métier

**Canal :** Web. **Lot :** 1.

Les rôles reprennent les acteurs du cadrage : direction du patrimoine, chef de campagne, superviseur, agent, responsable de site, détenteur, finance, administrateur fonctionnel, auditeur. Un rôle donne un ensemble d’actions, pas un accès aux données.

**Implications**

- L’agent constate. Il ne lance pas une campagne et ne solde pas un écart. La finance valide une sortie d’actif. Elle ne modifie pas un constat. L’auditeur lit. Il n’écrit pas.
- Ajouter un rôle plus tard est possible. Changer le sens d’un rôle alors que des campagnes sont closes brouille la lecture des signatures.
- Un même salarié peut porter deux rôles. Le cumul se règle dans A04, sur des périmètres explicites.

### A04. Habilitations par périmètre

**Canal :** Web, appliquées au web et au mobile. **Lot :** 1.

Un rôle s’exerce sur des sociétés, des sites, et éventuellement une campagne. Hors de ce périmètre, les lieux, les biens et les missions n’apparaissent pas.

**Implications**

- Un responsable du site de Lyon ne voit pas Nantes. Un agent ne télécharge que ses missions.
- Toute liste, tout export et tout tableau de bord passent par ce filtre. Une fonctionnalité nouvelle qui oublierait le périmètre ouvrirait le parc entier.
- Le périmètre se retire sans supprimer les actes passés. L’ancien agent reste l’auteur de ses constats.

### A05. Délégation temporaire

**Canal :** Web. **Lot :** 1.

Un titulaire peut confier son rôle sur un périmètre, pour une période, à un remplaçant (congé, renfort de campagne). La délégation a un début, une fin et un motif.

**Implications**

- Le journal distingue le titulaire et le délégataire. Le PV peut citer les deux.
- Une délégation échue reprend fin toute seule. Elle ne se prolonge pas par oubli.
- Utile dès la première campagne dès qu’un superviseur peut être absent. Sans elle, les équipes partagent un mot de passe, ce qui annule A01.

### A06. Journal d’audit

**Canal :** Web. **Lot :** 1.

Le journal enregistre les actes sensibles : connexion échouée répétée, changement de droit, modification de fiche, gel, lancement, constat, décision, signature, export. Il indique qui, quand, sur quel objet, et l’ancienne valeur lorsque c’est une correction.

**Implications**

- Le journal est consultable par l’audit et l’administrateur. Il n’est pas modifiable par les métiers.
- Il conditionne l’acceptation du logiciel par le contrôle interne. Mieux vaut un journal sobre dès le lot 1 qu’un journal complet ajouté après les premières campagnes : les actes d’avant n’y seront pas.
- Le volume suit le nombre de constats. La durée de conservation s’aligne sur celle des procès-verbaux (M05).

### A07. Politique d’inventaire et seuils

**Canal :** Web. **Lot :** 1 pour le paramètre, utilisé à partir des lots 3, 4 et 6.

L’administrateur enregistre les règles stables : fraîcheur attendue (chaque bien vu au moins tous les N mois), seuil de valeur ou familles qui remontent à la finance, taux d’étiquetage minimal pour lancer, durée de conservation, champs obligatoires du constat.

**Implications**

- Ces valeurs sont des décisions de direction, pas des réglages techniques. Elles se modifient avec une trace (A06).
- Une campagne déjà lancée garde les seuils qu’elle avait au lancement. Changer la politique en cours de route ne réécrit pas les écarts ouverts.
- Tant que la direction n’a pas fixé N et le seuil finance, les indicateurs de fraîcheur (Q04) et la file finance (J05) restent sans règle d’emploi.

### A08. Cloisonnement multi-sociétés

**Canal :** Web et mobile. **Lot :** 1.

Le groupe administre plusieurs entités juridiques dans le même outil. Chaque bien a une société propriétaire. Chaque site est rattaché à une ou plusieurs sociétés utilisatrices. Les droits (A04) s’appliquent société par société.

**Implications**

- Un bien de la filiale A peut se trouver dans un bâtiment utilisé par la filiale B. La fiche porte les deux informations. Les mélanger empêche ensuite de proposer une sortie d’actif à la bonne finance.
- Les exports et les PV se filtrent par société, y compris lorsqu’une campagne physique couvre un site partagé.
- Si l’entreprise n’a qu’une société aujourd’hui, le champ existe quand même. L’ajouter après coup oblige à réaffecter tout le parc.

### A09. Notifications

**Canal :** Web et mobile. **Lot :** 3.

Le logiciel prévient les personnes concernées : mission assignée, campagne lancée, local inaccessible, écart à qualifier, seuil dépassé, date de fin proche, PV à signer, délégation reçue. Chaque notification mène à l’écran de l’objet.

**Implications**

- Le destinataire est calculé à partir du rôle et du périmètre, pas d’une liste saisie à la main à chaque fois.
- Trop de messages noie les agents. On notifie les changements d’état, pas chaque constat conforme.
- Le canal (dans l’application, et courriel si l’entreprise le fournit) se choisit au lot 3. Le contenu reste le même.

### A10. Sessions et appareils terrain

**Canal :** Web pour l’admin, mobile pour l’usage. **Lot :** 5.

L’administrateur voit quels comptes ont un appareil enregistré, la date de dernière synchronisation, et peut révoquer un appareil perdu.

**Implications**

- Indispensable quand les agents travaillent hors connexion avec une copie des missions sur le téléphone (H14).
- Un appareil révoqué ne peut plus synchroniser. Les constats déjà remontés restent valides.
- À traiter avant d’équiper un prestataire. Au lot 3, si tout le monde est en ligne sur un site pilote, une révocation simple du compte (A02) suffit.

---

## B. Lieux

### B01. Référentiel des sociétés

**Canal :** Web. **Lot :** 1.

Fiche société : raison sociale, code interne, statut actif. C’est l’entité qui possède des biens et qui emploie des utilisateurs.

**Implications**

- Code stable, jamais réutilisé. Les exports finance et les PV s’y réfèrent.
- Désactiver une société retire ses biens des nouvelles campagnes et conserve les campagnes passées.
- Dépend de A08. C’est la première donnée à créer.

### B02. Sites

**Canal :** Web. **Lot :** 1.

Un site est un lieu géographique d’exploitation : nom, code, adresse, société utilisatrice, statut. C’est le niveau auquel on lance souvent une campagne partielle (G05) et auquel on nomme un responsable (B10).

**Implications**

- Le site est l’unité de pilotage de la direction (« où en est Lyon »). Découper trop fin (un site par bâtiment) multiplie les droits et les PV. Regrouper des adresses éloignées dans un seul site mélange des équipes qui ne se déplacent pas ensemble.
- L’adresse sert aux consignes et aux exports. Elle ne sert pas à suivre les agents.
- Un site sans bâtiment ne peut pas porter de biens en service.

### B03. Bâtiments

**Canal :** Web. **Lot :** 1.

Un bâtiment appartient à un site : code, nom, usage principal, nombre de niveaux, année, statut. Il peut aussi être un bien immobilier (C04).

**Implications**

- La fiche « contenant » (ce bâtiment a des niveaux et des locaux) et la fiche « bien immobilier » (ce bâtiment est possédé, loué, ou mis à disposition) restent deux objets liés. Les fusionner empêche d’inventorier le mobilier sans ouvrir un dossier juridique.
- Les campagnes ciblent souvent un bâtiment. Son code doit être stable et lisible sur les missions.
- Un bâtiment cédé sort des nouvelles campagnes. Ses campagnes anciennes restent lisibles.

### B04. Niveaux

**Canal :** Web. **Lot :** 1.

Étage ou niveau d’un bâtiment : indice, nom usuel (RDC, R+1, sous-sol). Les locaux s’y rattachent.

**Implications**

- Le niveau est le découpage naturel d’une mission dans un immeuble de bureaux (F10).
- Un niveau mal codé (deux « R+1 ») produit des trous invisibles au moment du gel.
- Les locaux techniques et parkings sont des niveaux ou des locaux typés (B06), selon l’usage du site. Le choix se fait une fois, au chargement initial, et se tient sur tout le site.

### B05. Locaux

**Canal :** Web. **Lot :** 1.

Le local est l’unité de localisation d’un bien : code unique, nom, niveau, type, statut. Un bien en service pointe vers un local.

**Implications**

- Inventaire « au bâtiment » seulement : les déplacements d’un bureau à l’autre deviennent invisibles. Le cadrage retient le local.
- Le code local est imprimé si l’on étiquette les portes (E04) et sert au constat.
- On n’efface pas un local qui a porté des biens ou des constats. On l’archive (B09, B12).

### B06. Typologie, surface et capacité

**Canal :** Web. **Lot :** 1 pour le type et le statut, surfaces utiles pleinement au lot 7.

Chaque local a un type : bureau, open space, salle de réunion, accueil, archive, sanitaire, local technique, parking, stockage, circulation. La surface et la capacité d’accueil préparent l’occupation (L04).

**Implications**

- Le type sert dès le lot 3 à exclure des locaux de la campagne (on n’inventorie pas les circulations) et à rédiger la consigne.
- Surface et capacité saisies plus tard restent possibles. Les prévoir sur la fiche dès le lot 1 évite une seconde reprise du référentiel.
- Une surface sans règle (utile, au sol, autre) ne se compare pas d’un site à l’autre. La règle se note dans A07 avant d’exploiter L04.

### B07. Zones d’inventaire

**Canal :** Web. **Lot :** 3.

Une zone regroupe des locaux pour en faire une mission réutilisable : « aile A du R+2 », « salle serveurs », « open space comptabilité ». Elle ne remplace pas le local.

**Implications**

- Une mission (F10) s’appuie sur une zone ou sur une liste de locaux. La zone évite de reconstruire le même regroupement à chaque campagne.
- Un local peut changer de zone d’une campagne à l’autre. Il ne peut pas être dans deux missions ouvertes de la même campagne (F11).
- Une zone trop grande fatigue l’agent et retarde la signature. Une zone trop petite multiplie le pilotage. L’essai pilote (F16) sert à calibrer.

### B08. Navigation et recherche des lieux

**Canal :** Web. **Lot :** 1.

Depuis une société, on descend jusqu’au local. La recherche retrouve un lieu par code, nom, adresse, responsable ou statut.

**Implications**

- C’est l’écran d’entrée du patrimoine. Les biens d’un local s’y affichent dès que C02 existe.
- La recherche respecte A04 : un utilisateur ne « tombe » pas sur un site hors droits, même par le code exact.
- Les codes stables (B02, B05) rendent la recherche fiable après l’import (P01).

### B09. Statuts de lieu

**Canal :** Web. **Lot :** 1.

Site, bâtiment et local portent un statut : en service, travaux, vacant, condamné, cédé ou archivé. Le statut commande l’entrée dans les nouvelles campagnes.

**Implications**

- Un local en travaux n’est pas un local vide à inventorier. Il se traite comme inaccessible ou exclu, avec motif (F06, H09).
- Passer un bâtiment à « cédé » demande qu’aucun bien en service n’y soit encore rattaché, ou qu’un mouvement de masse les emporte (D07).
- Le statut est daté. L’historique (B11) dit depuis quand le local est vacant, ce qui alimente plus tard L03.

### B10. Responsable de site et consignes d’accès

**Canal :** Web, consignes lisibles sur mobile pendant la campagne. **Lot :** 1, lecture mobile au lot 3.

Chaque site a un responsable nommé (compte A02) et des consignes : horaires, conditions d’entrée, contacts, locaux particuliers.

**Implications**

- Le responsable est le destinataire des notifications de lancement et des locaux inaccessibles. Sans titulaire, G04 et H09 n’ont personne à prévenir.
- Les consignes évitent de mettre des informations de sûreté dans la consigne générale de campagne. Elles restent visibles des seuls agents affectés au site.
- Le responsable de site confirme la visitabilité. Il ne qualifie pas les écarts, sauf s’il a aussi le rôle superviseur (A03).

### B11. Historique des lieux

**Canal :** Web. **Lot :** 1.

Toute modification de code, de rattachement, de statut, de surface ou de responsable est conservée avec auteur et date.

**Implications**

- Une campagne close continue de montrer les lieux tels qu’ils étaient nommés, grâce à la photo (F08) et à cet historique.
- Corriger une faute de frappe est permis. Remplacer un local par un autre via le même code est interdit : on archive et on crée.
- S’appuie sur A06. L’historique métier peut être plus lisible que le journal brut, mais il en reprend les faits.

### B12. Réorganisation des lieux

**Canal :** Web. **Lot :** 7.

Fusion de deux locaux, découpage d’un local, transfert d’un niveau vers un autre bâtiment. Les biens rattachés sont déplacés par des mouvements explicites, pas par un effet de bord silencieux.

**Implications**

- À n’ouvrir qu’une fois les campagnes réelles en cours : une fusion pendant une campagne lancée casse les missions. Elle est refusée sur un local couvert par une mission ouverte, ou traitée comme avenant (I08).
- Les constats passés gardent l’ancien local. Le référentiel vivant montre le nouveau.
- Tant que cette fonction n’existe pas, la règle d’exploitation est : archiver et recréer, puis transférer les biens un par un (D01).

---

## C. Biens

### C01. Nomenclatures de biens

**Canal :** Web. **Lot :** 2.

Familles et sous-familles paramétrables : mobilier, informatique, technique, sécurité, et le volet immobilier (terrain, bâtiment, lot). Une famille indique si le bien est suivi à l’unité ou en quantité, et s’il est étiqueté.

**Implications**

- Le périmètre d’une campagne (F05) et les seuils finance (A07) s’appuient sur ces familles. Les renommer après coup réécrit les filtres mentaux des équipes. On désactive une famille, on ne la réutilise pas pour autre chose.
- Le premier jeu se valide avec le patrimoine et la finance avant l’import. Un fichier source rangé autrement se traduit une fois, dans la correspondance d’import (P01).
- Trop de sous-familles ralentit la saisie mobile des biens trouvés (H08). Une dizaine de familles suffit au départ.

### C02. Fiche de bien rattaché unitaire

**Canal :** Web, consultation ciblée sur mobile pendant une mission. **Lot :** 2.

Un siège, un écran, un équipement : identifiant interne stable, code étiquette, désignation, famille, société propriétaire, statut, local, détenteur, marque, modèle, numéro de série.

**Implications**

- L’identifiant interne ne change jamais et n’est jamais réattribué, y compris après sortie. Le code étiquette peut, lui, être remplacé (E03).
- La fiche est la cible du scan. Une fiche incomplète (sans local) reste créable et tombe dans la liste de fiabilisation (C08).
- Le mobile affiche le strict nécessaire au constat. La fiche complète se tient sur le web.

### C03. Bien suivi en quantité

**Canal :** Web et mobile. **Lot :** 2, constat de quantité au lot 3.

Certains objets se suivent en lot dans un local : quantité, unité, désignation, famille. Le constat porte sur la quantité vue, pas sur un scan par objet.

**Implications**

- À réserver au petit mobilier homogène. Un lot « 40 chaises salle B » ne remplace pas quarante sièges de direction qui ont une valeur individuelle.
- L’écart de quantité (J02) n’existe que pour ces fiches. Le mélanger avec le suivi unitaire produit des manquants impossibles à justifier.
- La politique (A07) dit quelles familles ont le droit d’être en lot.

### C04. Fiche de bien immobilier

**Canal :** Web. **Lot :** 2.

Le terrain, le bâtiment ou le lot de copropriété comme actif : société propriétaire, mode de détention (pleine propriété, location, mise à disposition), lien vers le bâtiment physique (B03), statut.

**Implications**

- Cette fiche sert le patrimoine et, plus tard, les baux (N01). Elle n’est pas l’objet du scan de mobilier.
- Une campagne « des immeubles » vérifie des attributs (existence, occupation, état du bâtiment), pas un code-barres de chaise. Le modèle de constat (F14) doit pouvoir différer selon la nature.
- Tant que la direction n’a pas répondu à la question « inventorie-t-on les immeubles dès maintenant », la fiche existe en socle léger et la campagne pilote peut ne porter que sur les biens rattachés.

### C05. Statuts du bien

**Canal :** Web et mobile (lecture). **Lot :** 2.

Cycle : en commande, reçu, en service, en prêt, en réparation, en stock, proposé à la sortie, sorti. Le statut commande la présence dans la photo d’une campagne.

**Implications**

- La photo (F08) n’inclut par défaut que les statuts décidés dans le périmètre, en pratique « en service » et « en prêt ». Un bien en commande non livré qui apparaîtrait comme manquant fausse le PV.
- « Proposé à la sortie » laisse le bien visible tant que la finance n’a pas conclu (J05, P06). « Sorti » le retire des campagnes futures.
- Le passage d’un statut à l’autre est un mouvement (D02), pas une édition silencieuse de la fiche.

### C06. Société propriétaire, local et détenteur

**Canal :** Web. **Lot :** 2.

Trois rattachements indépendants : qui possède juridiquement, dans quel local l’objet se trouve, quel service ou quelle personne en répond au quotidien.

**Implications**

- Le détenteur est un service ou un compte connu (A02), pas un nom libre tapé différemment à chaque import. Sinon R01 et les relances ne trouvent personne.
- Un bien sans local reste hors des missions guidées. Il rejoint une mission spéciale « à localiser » ou la liste C08.
- Changer l’un des trois crée un mouvement (D01). Le corriger « en douce » sur la fiche efface la piste dont la campagne a besoin.

### C07. Recherche de biens

**Canal :** Web. **Lot :** 2. Recherche par code sur mobile via le scan (E06).

Recherche par code, désignation, famille, société, site, local, détenteur, statut, numéro de série, présence d’étiquette, ancienneté du dernier constat.

**Implications**

- Respecte le périmètre (A04) et distingue les biens sortis, qui restent cherchables avec un filtre explicite (C11).
- C’est l’outil de fiabilisation avant une campagne : le chef de campagne s’en sert pour vider C08.
- Un export (P02) reprend les mêmes filtres, pour éviter deux définitions d’une « liste des écrans de Lyon ».

### C08. Liste de fiabilisation

**Canal :** Web. **Lot :** 2.

File unique des biens en service incomplets : sans local, sans détenteur, sans famille, sans code alors que la famille exige une étiquette, doublon probable de numéro de série.

**Implications**

- Cette liste est le travail du patrimoine entre deux campagnes, et le préalable honnête d’un gel. Lancer avec des centaines de lignes ouvertes est possible, à condition que le PV le dise.
- Chaque ligne propose l’action de correction (compléter, fusionner, sortir). Elle disparaît quand la règle est satisfaite.
- L’import (P01) alimente cette liste au lieu de rejeter tout le fichier. Les lignes vraiment inexploitables restent dans le rapport d’import.

### C09. Photos et pièces de la fiche

**Canal :** Web, prise de photo mobile lors du constat. **Lot :** 2 pour la photo de référence, pièces riches au lot 7 (M01).

La fiche peut porter une photo de référence et, plus tard, des documents. Les photos prises en campagne restent attachées au constat, et peuvent devenir la nouvelle photo de référence si le patrimoine le décide.

**Implications**

- Le volume des photos conditionne les appareils et la synchronisation (H14). Une photo obligatoire sur chaque bien conforme ralentit la campagne et sature les téléphones. Elle reste obligatoire sur anomalie seulement (H10).
- Une photo de constat n’écrase pas seule la photo de référence. Le patrimoine choisit.
- Les droits d’accès aux photos sont ceux du bien. Pas de galerie transverse hors périmètre.

### C10. Valeur et référence comptable

**Canal :** Web, visible selon le rôle. **Lot :** 2 pour stocker le lien, lot 7 pour le circuit finance complet.

La fiche peut porter une valeur d’acquisition, une référence de l’outil comptable, et la société qui porte l’immobilisation. L’agent d’inventaire ne voit pas ces montants.

**Implications**

- Assets Pro ne calcule pas d’amortissement et ne passe pas d’écriture. Il conserve la référence et le montant transmis, utiles aux seuils (A07) et au PV.
- Masquer la valeur aux agents évite d’orienter le constat (« ce bien vaut cher, je le marque présent »). Le chef de campagne et la finance la voient.
- Si la finance refuse d’exposer les valeurs au départ, le champ reste vide et les seuils s’expriment par famille (informatique, sécurité) plutôt que par montant.

### C11. Consultation des biens sortis

**Canal :** Web. **Lot :** 2.

Un bien sorti n’apparaît plus dans les campagnes ni dans les listes courantes. Il reste ouvrable par recherche explicite, avec sa date de sortie, son motif et ses campagnes passées.

**Implications**

- Indispensable quand un « excédent » est en réalité un bien déjà sorti des comptes, ou l’inverse.
- La conservation suit M05. Un bien sorti n’est pas un bien supprimé.
- Réactiver un bien sorti est un mouvement exceptionnel, tracé, réservé au patrimoine. Ce n’est pas une édition de statut.

### C12. Historique de la fiche bien

**Canal :** Web. **Lot :** 2.

Chronologie : créations, mouvements, campagnes où le bien était attendu, constats, décisions, changements d’étiquette.

**Implications**

- C’est l’écran que l’audit ouvre en cas de contestation. Il assemble des faits tenus ailleurs (D08, K10, A06) sans les recopier à la main.
- Un bien inventorié plusieurs années de suite montre sa fraîcheur réelle, celle qu’utilise Q04.
- L’historique survit à la réorganisation des locaux (B12) : les anciens noms restent ceux du moment du constat.

---

## D. Mouvements

### D01. Mouvement unitaire

**Canal :** Web. **Lot :** 2.

Action datée qui change le local, le détenteur, le statut ou la société d’un bien. L’auteur et le motif sont obligatoires. La fiche montre ensuite la situation nouvelle.

**Implications**

- C’est le geste quotidien du patrimoine entre deux campagnes : un écran change de bureau, un portable part en réparation.
- Sans mouvement, les équipes corrigent la fiche en place et la campagne suivante ne sait plus depuis quand l’information est fausse.
- Un mouvement sur un bien couvert par une campagne lancée est marqué (D04). Il ne modifie pas la photo.

### D02. Typologie des mouvements

**Canal :** Web. **Lot :** 2.

Types prévus : affectation initiale, transfert de local, changement de détenteur, mise en prêt, retour de prêt, mise en réparation, retour de réparation, mise en stock, proposition de sortie, sortie, changement de société.

**Implications**

- Le type détermine le statut d’arrivée (C05) et si le bien reste dans les campagnes.
- « Proposition de sortie » et « sortie » ne sont pas le même acte. Le second attend, selon le seuil, la finance (J05).
- Ajouter un type plus tard est possible. En supprimer un déjà utilisé casse l’historique. On le désactive.

### D03. Effet immédiat sur la fiche courante

**Canal :** Web. **Lot :** 2.

Dès qu’un mouvement est enregistré, la recherche, les listes et les futures photos utilisent la nouvelle situation. Les photos de campagnes déjà gelées ne bougent pas.

**Implications**

- Deux « vérités » coexistent volontairement pendant une campagne : la photo, et le référentiel vivant. Les écrans doivent dire laquelle ils montrent.
- Un transfert enregistré le mardi explique un constat « déplacé » du lundi, via D04.
- Annuler un mouvement se fait par un mouvement inverse motivé, pas par suppression. Sinon le journal et la fiche divergent.

### D04. Mouvement pendant campagne

**Canal :** Web, visible dans le dossier de campagne. **Lot :** 3.

Tout mouvement touchant un bien présent dans une photo de campagne lancée est étiqueté « pendant campagne », avec le lien vers la campagne.

**Implications**

- Le superviseur s’en sert pour ne pas qualifier comme perte un bien parti en réparation en cours d’inventaire.
- Cela n’autorise pas à déplacer le mobilier pour « aider » les agents. La consigne (F15) demande de limiter les mouvements non urgents.
- Sans ce marquage, le taux de manquants du PV mélange pertes réelles et vie normale du site.

### D05. Demande de mouvement par le détenteur

**Canal :** Web (espace R). **Lot :** 7.

Le service affectataire déclare un besoin de transfert, de mise en réparation ou de sortie. Le patrimoine accepte, refuse ou demande un complément. Tant que ce n’est pas accepté, la fiche ne change pas.

**Implications**

- Au lot 2, seul le patrimoine saisit les mouvements. Ouvrir la saisie à tous les occupants sans circuit produit un référentiel que plus personne ne croit.
- Chaque demande acceptée devient un mouvement D01, avec le demandeur en motif.
- Cette fonction n’a de sens qu’une fois les détenteurs fiables (C06, R01).

### D06. Mouvement de masse

**Canal :** Web. **Lot :** 7.

Un déménagement ou une réorganisation applique le même type de mouvement à une liste de biens : du local A vers le local B, ou d’un détenteur vers un autre, avec un motif commun.

**Implications**

- Chaque bien garde son propre mouvement. Annuler la masse annule par de nouveaux mouvements, bien par bien s’il le faut.
- Interdit sur des biens couverts par une mission ouverte, sauf avenant de campagne (I08).
- Utile après le pilote. Pendant le pilote, les volumes tiennent dans D01, et l’interdiction de masse évite une erreur irréversible.

### D07. Historique des mouvements

**Canal :** Web. **Lot :** 2.

Liste chronologique filtrable, sur un bien ou sur un local : qui a déplacé quoi, quand, pourquoi.

**Implications**

- C’est la réponse à « qui a sorti cet écran du bureau 204 ». Le constat d’inventaire ne remplace pas cette question.
- Alimente C12. Exportable avec les mêmes droits que la fiche (P02).
- Un mouvement issu d’une décision de campagne (J11) cite la campagne et l’écart. On distingue ainsi la vie courante et la régularisation d’inventaire.

---

## E. Étiquettes

### E01. Code d’étiquette

**Canal :** Web. **Lot :** 2 pour le code, impression au lot 5.

Chaque bien unitaire étiquetable reçoit un code unique. Le QR ou le code-barres contient ce code, et seulement ce code. La fiche reste côté serveur.

**Implications**

- Le code survit au changement de local, de détenteur et de désignation. On ne réimprime pas parce qu’un service a été renommé.
- Deux biens ne partagent jamais un code actif. Un code invalidé n’est pas réattribué.
- Coller les étiquettes est un chantier physique, souvent plus long que le logiciel. E02 le prépare. Il ne le réalise pas.

### E02. Génération et impression

**Canal :** Web. **Lot :** 5.

À partir d’une sélection (un site, les biens sans étiquette, le périmètre d’une campagne), le logiciel produit une planche imprimable et marque les codes comme « émis ».

**Implications**

- « Émis » ne veut pas dire « collé ». Le taux utile est le taux de biens dont l’étiquette a été lue au moins une fois, ou confirmée collée. Le paramètre se fixe dans A07 pour la checklist G01.
- La planche suit le périmètre de l’utilisateur. On n’imprime pas les codes d’une autre société.
- Prévoir l’imprimante et le support (étiquette patrimoniale) est une décision logistique du lot 5, à caler avec la première campagne multi-sites.

### E03. Invalidation et remplacement

**Canal :** Web, signalement mobile si l’étiquette est illisible. **Lot :** 5.

Une étiquette perdue, arrachée ou doublonnée est invalidée avec motif. Un nouveau code est émis. L’historique du bien garde les anciens codes pour qu’un scan tardif soit reconnu comme « code retiré ».

**Implications**

- Un scan d’un code invalidé ne crée pas un second bien. Il ouvre le bien d’origine et signale que l’étiquette n’est plus la bonne.
- Le motif « illisible » saisi sur le terrain (H04) alimente une liste de réimpression pour le superviseur.
- Sans invalidation, les agents recollent un second QR et la campagne suivante trouve deux identités.

### E04. Étiquette de local

**Canal :** Web et mobile. **Lot :** 5.

Un local peut recevoir son propre code. Le scanner le lit pour dire « je travaille dans ce local », puis les biens constatés s’y rattachent par défaut.

**Implications**

- Fort gain de vitesse et moins d’erreurs de local. Ce n’est pas bloquant pour la campagne pilote : l’agent choisit le local dans la mission.
- Le code local suit les mêmes règles qu’E01 : unique, non réattribué, invalidé si le local est archivé (B12).
- À lancer bâtiment par bâtiment, en même temps que l’étiquetage des biens, pour ne pas multiplier les chantiers.

### E05. Taux d’étiquetage

**Canal :** Web. **Lot :** 5.

Indicateur : part des biens unitaires d’une famille étiquetable qui ont un code actif, par site et pour un périmètre de campagne.

**Implications**

- La checklist de lancement (G01) peut exiger un seuil, ou une dérogation du chef de campagne. Le seuil vit dans A07.
- Un taux bas n’empêche pas de compter : le constat manuel reste possible (H04), avec motif. Il allonge la campagne.
- Le taux se lit avant de fixer la date de lancement, pas le matin même.

### E06. Résolution d’un code scanné

**Canal :** Mobile, règle commune. **Lot :** 3 en ligne, lot 5 avec codes invalidés et hors connexion.

Lire un code retrouve le bien, dit s’il est attendu dans la mission, dans une autre zone, inconnu, ou invalidé, et ouvre le bon constat.

**Implications**

- C’est la fonction qui relie l’étiquette physique au référentiel. Elle applique A04 : un code d’un site interdit informe l’agent sans ouvrir la fiche.
- Hors connexion, la résolution se fait sur les missions téléchargées. Un code hors lot téléchargé est stocké comme « à résoudre à la synchro » (H14).
- Le comportement de chaque cas est celui du chapitre H. On ne crée pas une deuxième logique de scan dans un autre écran.

---

## F. Préparation de campagne

### F01. Ouverture d’une campagne

**Canal :** Web. **Lot :** 3.

Créer une campagne en brouillon : nom, société, type, auteur. Rien n’est gelé. Rien n’est visible des agents.

**Implications**

- Plusieurs brouillons peuvent coexister. Un même local peut figurer dans deux brouillons. Il ne pourra pas figurer dans deux campagnes lancées en même temps sur les mêmes biens : le contrôle se fait au plus tard au feu vert (G01).
- Le nom apparaît sur le PV et les notifications. Il cite le site et l’année, de façon stable.
- Seuls le chef de campagne et la direction du patrimoine créent une campagne (A03).

### F02. Types de campagne

**Canal :** Web. **Lot :** 3.

Type choisi à l’ouverture : annuelle, tournante, ciblée, de reprise, d’entrée ou de sortie (déménagement), de contrôle. Le type fixe l’objectif affiché et les indicateurs mis en avant.

**Implications**

- Le type ne change plus après lancement. Une annuelle qui devient « contrôle » en cours de route rend le PV illisible.
- L’inventaire tournant s’appuie sur la fraîcheur (Q04) pour proposer les biens les plus anciens. Cette aide arrive au lot 6. Au lot 3, le type est surtout un libellé et une règle de périmètre.
- La campagne de contrôle (S01) est un type, avec un périmètre tiré d’une campagne close.

### F03. Objectif, sponsor et fenêtre

**Canal :** Web. **Lot :** 3.

Objectif en une phrase, sponsor (signataire côté patrimoine), date de début, date de fin, règle en cas de dépassement.

**Implications**

- L’objectif est recopié dans la consigne agent (F15) et dans le PV (K04). Une phrase vague (« faire l’inventaire ») ne guide pas les cas limites.
- Le sponsor est un compte réel. C’est lui qui reçoit le PV à signer (K05). Son absence bloque le feu vert.
- La fenêtre alimente les retards (G07). La prolonger ensuite est un acte tracé (I04), pas une édition de la date d’origine.

### F04. Périmètre par les lieux

**Canal :** Web. **Lot :** 3.

Sélection des sites, bâtiments, niveaux, locaux inclus. Le résultat est une liste de locaux, pas une phrase.

**Implications**

- S’appuie sur B02 à B05. Un référentiel de lieux incomplet se voit ici : la campagne ne peut pas inventer un étage absent.
- Inclure un site entier inclut ses locaux en service. Les locaux archivés, cédés ou explicitement exclus ne suivent pas.
- Le périmètre lieu est la base des missions (F10). Le changer après découpage exige de reconstruire les missions touchées.

### F05. Périmètre par les biens

**Canal :** Web. **Lot :** 3.

Filtre additionnel : familles, statuts, mode unitaire ou lot, étiquetés seulement ou non. La combinaison avec F04 donne la liste des biens attendus.

**Implications**

- Une campagne mobilier + informatique sur deux sites reste lisible. Une campagne « tout le parc, toutes familles, douze sites » dans le même geste noie le pilotage. Rien ne l’interdit ; la simulation (F07) doit rendre le volume visible avant l’affectation.
- Les statuts inclus se figent dans la photo. Un bien qui passe « en réparation » après le gel reste attendu, avec un mouvement pendant campagne (D04).
- Les familles viennent de C01. Un bien sans famille tombe dans C08 et n’entre pas dans le périmètre tant qu’il n’est pas qualifié, sauf dérogation affichée.

### F06. Exclusions motivées

**Canal :** Web. **Lot :** 3.

Retirer un local ou un bien du périmètre, avec un motif obligatoire : travaux, danger, logement de fonction, bien d’un prestataire, double emploi.

**Implications**

- L’exclusion figure au PV. Elle évite de transformer un choix en « oubli ».
- Un local exclu n’a pas de mission et ne compte ni dans la couverture ni dans les manquants.
- L’exclusion après lancement n’est plus une édition : c’est un avenant (I08) ou un local inaccessible (H09) si l’empêchement est découvert sur place.

### F07. Simulation chiffrée du périmètre

**Canal :** Web. **Lot :** 3.

Avant gel, affichage immédiat : nombre de locaux, nombre de biens attendus, répartition par famille et par bâtiment, biens sans étiquette, biens sans local, biens dont le dernier constat dépasse la fraîcheur, valeur totale si C10 est renseignée et si l’utilisateur a le droit de la voir.

**Implications**

- C’est l’outil de décision du sponsor : le périmètre est-il tenable dans la fenêtre (F03) ?
- Les chiffres sont recalculés à chaque changement de filtre. Ils ne sont pas encore la photo.
- Un écart énorme entre « biens attendus » et capacité des équipes se traite en réduisant le périmètre ou en allongeant la fenêtre, avant le gel.

### F08. Photo du référentiel

**Canal :** Web. **Lot :** 3.

Acte de gel : copie datée, pour chaque bien attendu, de l’identifiant, de la désignation, de la famille, du local, du détenteur, de l’état connu, de la quantité, de la valeur autorisée, du numéro de série, de la présence d’un code actif.

**Implications**

- Tous les constats se comparent à cette copie. Le référentiel vivant peut continuer à recevoir des mouvements (D04).
- Régénérer la photo est permis tant que la campagne n’est pas lancée, avec trace. Après lancement, seule une photo complémentaire d’avenant (I08) ajoute des biens.
- La photo est conservée aussi longtemps que le PV (M05). Elle est la pièce qui rend le PV vérifiable.

### F09. Consultation de la photo

**Canal :** Web. **Lot :** 3.

Le chef de campagne et le superviseur parcourent la photo : par local, par famille, biens déjà constatés ou non. L’agent voit la partie qui correspond à sa mission, pas la photo entière.

**Implications**

- Évite qu’un agent « prépare » son constat en lisant des zones qui ne sont pas à lui.
- L’écran dit clairement « photo du 12 mars » pour ne pas le confondre avec la fiche vivante.
- Sert de base au reste à faire (H02) et au taux de couverture (K03).

### F10. Missions

**Canal :** Web. **Lot :** 3.

Découper la photo en missions : une zone ou une liste de locaux, un responsable, des co-équipiers éventuels, un début, une fin, un mode de comptage.

**Implications**

- La mission est l’unité de travail mobile et l’unité de relance. Sans mission, le lancement n’a rien à envoyer.
- Une mission sans responsable ne passe pas le feu vert. Une mission trop chargée se voit grâce à F07 appliqué à la mission (nombre de biens).
- Co-équipiers : un responsable signe la fin (H13). Les autres constatent. Le PV cite le responsable de mission.

### F11. Contrôle des trous et des chevauchements

**Canal :** Web. **Lot :** 3.

Avant le feu vert, le logiciel liste les locaux du périmètre absents de toute mission, et les locaux présents dans deux missions. Les deux listes doivent être vides, ou chaque reste doit être une exclusion motivée (F06).

**Implications**

- C’est la règle qui empêche le double comptage et les zones oubliées. Elle est bloquante (G01).
- Le contrôle se relance à chaque modification de mission. Un import de dernière minute dans le périmètre rouvert crée de nouveaux trous.
- Un chevauchement accepté « exceptionnellement » n’existe pas : deux agents sur le même local produisent deux vérités que J12 ne sait pas trancher proprement. On découpe autrement.

### F12. Mode de comptage

**Canal :** Web, exécuté sur mobile. **Lot :** 3.

Par mission : mode guidé (liste des biens attendus à traiter) ou mode scan (on balaie, le reste à faire se déduit). Le mode est fixé avant lancement.

**Implications**

- Le guidé convient aux bureaux et aux listes courtes. Le scan convient aux zones denses déjà étiquetées. Un mode scan sans étiquettes (E05 bas) se transforme en saisie manuelle lente.
- Changer de mode après des constats fausse le reste à faire. C’est interdit après le premier constat de la mission.
- Les deux modes produisent le même objet : un constat (H05 et suivants). Le PV n’a pas à distinguer le mode, sauf dans la méthode décrite au K04.

### F13. Affectation des équipes

**Canal :** Web. **Lot :** 3.

Nommer l’agent responsable, les co-équipiers et le superviseur de la zone. L’affectation donne le droit de télécharger la mission (A04 appliqué à la campagne).

**Implications**

- Affecter un agent ne lui ouvre pas le site entier. Cela lui ouvre cette mission.
- Réaffecter avant le premier constat est libre pour le chef de campagne (I06). Après des constats, les constats restent au nom de celui qui les a saisis.
- Le superviseur de zone est le qualificatif des écarts (J03). S’il n’est pas nommé, la qualification remonte au chef de campagne.

### F14. Modèle de constat

**Canal :** Web, appliqué sur mobile. **Lot :** 3.

Champs figés pour la campagne : présence, local constaté, état, quantité si lot, photo, commentaire, motif d’absence d’étiquette. Les champs obligatoires selon la situation sont définis ici.

**Implications**

- On ne change pas le modèle après lancement : des constats anciens deviendraient incomplets au regard d’une règle nouvelle.
- Un modèle unique pour la campagne pilote. Des modèles par famille (un constat « bâtiment » différent d’un constat « écran ») sont une évolution, à n’ouvrir que si C04 entre vraiment dans la même campagne.
- Le modèle court est un choix de qualité. Chaque champ ajouté est un champ que l’agent sautera sous la pression du temps.

### F15. Consigne de campagne

**Canal :** Web, lecture mobile (H16). **Lot :** 3.

Texte court visible avant de commencer : ce qui se compte, ce qui s’ignore (affaires personnelles, consommables, matériel de prestataire, biens du bailleur), que faire d’un local fermé, qui appeler.

**Implications**

- La consigne est versionnée. La version en vigueur au lancement est celle citée au PV.
- Elle ne remplace pas les règles du logiciel. Elle traite les cas que le référentiel ne connaît pas.
- Une consigne différente par site est possible si la campagne est multi-sites. Une consigne différente par agent ne l’est pas.

### F16. Essai sur zone pilote

**Canal :** Web et mobile. **Lot :** 3, obligatoire pour la toute première campagne de l’entreprise.

Jouer une vraie zone : gel, mission, scans, un écart volontaire, synchronisation, qualification. Puis annuler les constats d’essai, avec trace, sans les verser au PV.

**Implications**

- L’essai révèle les fiches fausses, les étiquettes manquantes et le temps passé par local. Il sert à ajuster F07 et F15.
- L’annulation est un acte d’administrateur de campagne, journalisé. Un constat d’essai non annulé pollue la couverture.
- Après la première campagne réelle réussie, l’essai n’est plus bloquant. Il reste disponible.

### F17. Équipes réutilisables

**Canal :** Web. **Lot :** 3.

Groupe nommé d’agents et d’un superviseur, rattaché à un site, que l’on pose sur des missions sans ressaisir les personnes.

**Implications**

- Le groupe ne donne aucun droit permanent. Les droits naissent de l’affectation à une mission (F13).
- Utile dès qu’un site a plus de quelques agents. Sur un pilote à deux personnes, la saisie directe dans la mission suffit, et le groupe peut attendre.
- Un agent retiré du groupe n’est pas retiré des missions déjà lancées. On le réaffecte explicitement (I06).

---

## G. Lancement

### G01. Checklist de feu vert

**Canal :** Web. **Lot :** 3.

Liste bloquante affichée avant lancement : objectif et sponsor, périmètre non vide, photo générée, aucun trou ni chevauchement, chaque mission a un responsable, modèle de constat figé, consigne publiée, seuil d’étiquetage atteint ou dérogé, essai accepté s’il est exigé.

**Implications**

- Le bouton Lancer reste inactif tant qu’une ligne bloquante est ouverte. On ne contourne pas la liste par un droit administrateur masqué.
- Les lignes non bloquantes (responsables de site informés) s’affichent quand même, pour que le chef de campagne les voie.
- Le contenu de la checklist reprend A07. Durcir la politique se fait avant de préparer, pas le jour du feu vert.

### G02. Acte de lancement

**Canal :** Web. **Lot :** 3.

Action explicite du chef de campagne : date, heure, auteur. La campagne passe à « lancée ». La photo devient la référence officielle. L’horloge des retards démarre.

**Implications**

- Lancer n’est pas « enregistrer la date de début ». Tant que l’acte n’est pas fait, les agents ne voient rien.
- L’acte est journalisé (A06) et notifié (G04). Il apparaît au PV.
- Le sponsor peut être celui qui lance, ou seulement celui qui a donné le feu vert. Le cadrage retient : le sponsor décide, le chef de campagne réalise l’acte. Les deux noms sont gardés.

### G03. Ouverture des missions aux agents

**Canal :** Mobile. **Lot :** 3.

Au lancement, chaque mission affectée devient téléchargeable et ouvrable par son responsable et ses co-équipiers. Les autres comptes ne la voient pas.

**Implications**

- Dépend de F13 et A04. Un agent affecté après le lancement reçoit sa mission au moment de l’affectation, sans relancer toute la campagne.
- Une mission ouverte est modifiable sur le terrain seulement par des constats. Son périmètre de locaux ne change que par avenant (I08).
- Si le téléphone n’a pas encore synchronisé, l’agent voit une campagne vide. L’écran le dit, au lieu d’afficher « rien à faire ».

### G04. Notification de lancement

**Canal :** Web et mobile. **Lot :** 3.

Agents, superviseurs et responsables de site reçoivent : nom de la campagne, leurs zones, dates, lien vers la consigne.

**Implications**

- Le responsable de site est informé même s’il ne constate pas. Il prépare les accès (B10).
- Relancer la notification est possible (I03). Ce n’est pas un second lancement et cela ne décale pas l’horloge.
- Les occupants des bureaux ne sont pas notifiés un par un au lot 3. Les prévenir est une tâche du responsable de site, décrite dans la consigne. L’espace détenteur (R) pourra les prévenir plus tard.

### G05. Lancement par site

**Canal :** Web. **Lot :** 5.

Dans une même campagne, chaque site a sa propre date de lancement et sa propre fin. Un site non lancé reste affiché « non lancé ». Sa photo peut être complétée au moment où on le lance, sans rouvrir les sites déjà ouverts.

**Implications**

- Le PV final consolide. Il ne présente pas un site non visité comme inventorié.
- Deux horloges coexistent. Les retards (G07) se calculent par site.
- Inutile pour un pilote mono-site. Indispensable dès que la direction veut un seul dossier annuel pour plusieurs sites étalés dans le temps.

### G06. Annulation du lancement avant constat

**Canal :** Web. **Lot :** 3.

Si aucun constat n’existe, le chef de campagne annule le lancement avec motif. La campagne revient en préparation. Les missions disparaissent des mobiles. La photo est conservée ou régénérée, au choix tracé.

**Implications**

- Dès le premier constat, l’annulation n’est plus proposée. On suspend (I05) ou l’on va jusqu’à la clôture avec des réserves.
- Les agents déjà notifiés reçoivent l’annulation (A09).
- Cela évite de « bricoler » une campagne mal partie par des constats fictifs.

### G07. Calcul des retards

**Canal :** Web. **Lot :** 3 pour l’indicateur de base, lot 6 pour l’exploitation complète.

Une mission est en retard si sa date de fin est dépassée et qu’elle n’est pas signée. Une campagne est en retard si sa fenêtre est dépassée et qu’elle n’est pas en clôture.

**Implications**

- Le retard est visible sur I01. Il ne change pas les droits : une mission en retard accepte encore des constats, tant que la campagne n’est pas en clôture.
- La prolongation (I04) recule l’échéance et garde la date d’origine dans l’historique.
- Les relances (I03) s’appuient sur ce calcul. Sans date de fin sérieuse en F03, tout le monde est « en retard » ou personne ne l’est.

---

## H. Exécution terrain

### H01. Mes missions

**Canal :** Mobile. **Lot :** 3.

Liste des missions ouvertes de l’agent : campagne, zone, dates, nombre de biens, avancement, état de synchronisation.

**Implications**

- Écran d’accueil du mobile. S’il est vide, le texte dit pourquoi : rien d’affecté, campagne non lancée, ou lot non téléchargé.
- L’agent ne voit pas les missions des autres. Le superviseur a une vue plus large sur le web (I01), pas une liste géante sur le téléphone.
- Terminer une mission la fait sortir de « à faire » et rester dans « terminées » jusqu’à la fin de la campagne, pour relecture.

### H02. Reste à faire

**Canal :** Mobile. **Lot :** 3.

Dans une mission guidée, liste des biens attendus non encore constatés, regroupés par local. Dans une mission en scan, même information en compteur, avec la possibilité d’ouvrir le reste.

**Implications**

- Le reste à faire est calculé contre la photo de la mission, pas contre le référentiel vivant.
- Un bien ajouté par avenant apparaît dans le reste à faire avec une marque « ajouté en cours ».
- C’est ce que l’agent solde avant de signer (H13). Signer avec un reste non qualifié est refusé, ou exige un motif de fin partielle visible du superviseur.

### H03. Scan du code

**Canal :** Mobile. **Lot :** 3.

La caméra lit un QR ou un code-barres et appelle la résolution (E06).

**Implications**

- Parcours le plus court du terrain. Le succès ouvre directement le constat prérempli.
- La qualité optique (écran cassé, étiquette sous film) justifie H04. Le scan n’est pas le seul chemin.
- Le scan d’un code de local (E04) change le local courant. Il ne crée pas un constat de bien.

### H04. Saisie manuelle du code

**Canal :** Mobile. **Lot :** 3.

Si l’étiquette est absente ou illisible, l’agent saisit le code ou cherche le bien dans la liste de la mission. Le motif est obligatoire : absente, illisible, jamais étiqueté.

**Implications**

- Le motif « illisible » alimente la réimpression (E03).
- La recherche manuelle est limitée à la mission, pour éviter qu’un agent rattache un constat au mauvais site par homonymie.
- Un bien sans code et absent de la liste part en « trouvé non répertorié » (H08), pas en saisie libre d’un identifiant inventé.

### H05. Constat conforme rapide

**Canal :** Mobile. **Lot :** 3.

Bien attendu, au bon endroit : l’agent confirme la présence et l’état « bon », en un geste. Le constat est enregistré à son nom, avec l’heure.

**Implications**

- Doit rester le cas le plus rapide. C’est lui qui rend une campagne de plusieurs milliers de biens faisable.
- « Bon » est une valeur d’état, pas une absence de constat. Le bien compte dans la couverture (K03).
- Modifier son propre constat reste possible tant que la mission n’est pas signée. Après signature, seul un renvoi du superviseur (I07) rouvre.

### H06. Constat de déplacement

**Canal :** Mobile. **Lot :** 3 pour la saisie, qualification au lot 4.

Le bien est attendu dans la mission mais dans un autre local, ou l’agent indique le local réel. Le constat enregistre le local vu. Il ne met pas à jour la fiche vivante.

**Implications**

- La mise à jour définitive est une décision (J04) appliquée à la clôture (J11). Sinon le référentiel change avant que le superviseur ait vu le cas.
- Déplacement interne à la mission et déplacement vers une autre zone ne se traitent pas pareil. Le second est un « trouvé hors zone » (H07).
- Le commentaire est obligatoire (H11), au minimum pour dire dans quel local voisin.

### H07. Bien trouvé hors zone

**Canal :** Mobile. **Lot :** 4.

Le code lu appartient à un bien attendu ailleurs : autre mission, autre site, autre société autorisée à être vue. L’agent enregistre le lieu de découverte. Aucun transfert n’est fait.

**Implications**

- Si le bien est hors du périmètre de droits de l’agent, le mobile confirme seulement « ce code n’est pas dans votre mission » et stocke le code et le local, sans afficher la fiche étrangère (A04).
- Le superviseur voit ensuite l’écart de type déplacé ou entité (J02).
- Deux agents peuvent ainsi « se renvoyer » le même bien. Le conflit se traite en I et J, pas en écrasant le premier constat.

### H08. Bien trouvé non répertorié

**Canal :** Mobile. **Lot :** 4.

Code inconnu, ou objet sans étiquette absent de la liste : fiche provisoire avec photo, local, description, famille supposée. Ce n’est pas encore un bien du référentiel.

**Implications**

- La création définitive est une décision patrimoine (J10). Cela évite d’entrer dans la base les affaires personnelles et le matériel des prestataires.
- La fiche provisoire a un identifiant d’écart, pas un identifiant de bien. Elle ne reçoit pas d’étiquette définitive tant qu’elle n’est pas qualifiée.
- Au lot 3, si l’on veut aller au PV sans circuit d’écarts complet, ces trouvailles se notent quand même ainsi, et le chef de campagne les traite dans une liste simple. Le circuit riche est le lot 4.

### H09. Local inaccessible

**Canal :** Mobile. **Lot :** 3.

L’agent marque un local fermé, en travaux ou dangereux, avec motif. Les biens attendus de ce local ne deviennent pas des manquants. Ils deviennent « non couverts », en attente de replanification.

**Implications**

- Le responsable de site est notifié (B10, A09). Le superviseur replanifie ou accepte la non-couverture en clôture (K02).
- Confondre inaccessible et manquant gonfle les pertes et détruit la confiance dans le PV. C’est pour cela que le geste est distinct de H05.
- Un local rendu accessible plus tard se rouvre dans la même mission. Les constats faits ensuite remplacent le statut « non couvert » pour ces biens.

### H10. Photo d’anomalie

**Canal :** Mobile. **Lot :** 3.

Dès que la présence ou l’état s’écarte de l’attendu, une photo est exigée par le modèle (F14). Elle est attachée au constat.

**Implications**

- La photo est la pièce que le superviseur regarde pour qualifier sans retourner sur place (J03).
- Elle voyage avec la synchronisation. Hors connexion, elle reste sur l’appareil jusqu’au retour réseau (H14). Un appareil perdu après coup peut perdre des photos non synchronisées : la consigne demande une synchro dès que le réseau revient.
- Le poids des images se règle (compression) pour qu’une mission de sous-sol tienne sur l’appareil. C’est un paramètre du lot 5, à tester en F16.

### H11. Commentaire obligatoire

**Canal :** Mobile. **Lot :** 3.

Tout constat non conforme exige un commentaire. Un constat conforme peut en avoir un, sans l’exiger.

**Implications**

- Le commentaire est la matière de la qualification. « Pas là » ne suffit pas. Le modèle peut proposer des motifs courts (introuvable, dit emporté, étiquette manquante) plus une ligne libre.
- Les motifs courts deviennent filtrables dans les écarts (J02). Le texte libre reste la justification.
- Rendre le commentaire obligatoire aussi sur les conformes fatigue les agents et dégrade les deux.

### H12. État et quantité constatés

**Canal :** Mobile. **Lot :** 3.

État : bon, à surveiller, dégradé, hors service. Quantité : pour les biens C03, la quantité vue.

**Implications**

- L’état « dégradé » ou « hors service » ouvre un écart même si le bien est au bon endroit (J02). Il peut aussi, plus tard, ouvrir un signalement d’exploitation (O01). On ne crée pas deux saisies le même jour : le constat d’inventaire suffit, l’exploitation le reprend.
- La quantité constatée comparée à la quantité de la photo produit l’écart de quantité. Une quantité égale est un constat conforme.
- L’échelle d’état est celle du modèle figé. L’enrichir en cours de campagne est interdit (F14).

### H13. Signature de fin de mission

**Canal :** Mobile. **Lot :** 3.

L’agent responsable déclare la mission terminée. Le logiciel contrôle le reste à faire : chaque bien est constaté, inaccessible, ou explicitement laissé avec motif. La signature est nominative et horodatée.

**Implications**

- Signer veut dire « j’ai fini ma zone », pas « tout est conforme ». Les écarts restent ouverts pour J03.
- Après signature, les constats de la mission ne sont plus éditables par l’agent. Le superviseur peut renvoyer (I07).
- Une mission non signée bloque l’entrée en clôture (K01), sauf annulation motivée de la mission par le chef de campagne.

### H14. Mode hors connexion

**Canal :** Mobile. **Lot :** 5.

L’agent télécharge la mission et sa photo avant d’entrer dans une zone sans réseau. Il constate normalement. Les constats et photos s’empilent sur l’appareil et remontent à la reconnexion.

**Implications**

- Parcours normal des sous-sols, locaux techniques et sites distants, pas un mode dégradé caché.
- Le téléphone contient une copie de la mission. Cela renforce le besoin de comptes nominatifs (A01) et de révocation d’appareil (A10).
- Le lot 3 peut se faire entièrement en ligne sur un bâtiment de bureaux. Annoncer une campagne en sous-sol avant le lot 5 promet un fonctionnement que l’application n’a pas encore.

### H15. Conflits de synchronisation

**Canal :** Mobile pour la détection, Web pour la décision. **Lot :** 5.

Si deux appareils envoient un constat différent sur le même bien, les deux sont conservés et marqués en conflit. Rien n’est écrasé. Le superviseur choisit ou demande un nouveau passage.

**Implications**

- Règle de confiance : le terrain ne perd pas un constat parce qu’un collègue a synchronisé plus tard.
- Un conflit non tranché bloque la signature définitive de la clôture (K02), pas la saisie.
- Le cas le plus fréquent est le double scan du même objet conforme. Le traitement peut proposer « identiques, fusionner » quand les deux constats disent la même chose, et ne demander un arbitrage que s’ils divergent.

### H16. Consigne lisible sur le mobile

**Canal :** Mobile. **Lot :** 3.

Avant le premier constat, et à tout moment ensuite, l’agent ouvre la consigne (F15) de sa campagne, dans la version gelée au lancement.

**Implications**

- Évite la feuille volante qui n’est pas la même d’une équipe à l’autre.
- La version lue est enregistrée au moment de la signature de mission, pour le PV.
- Une consigne modifiée après lancement ne remplace la version des agents déjà partis. La nouvelle version est un avenant notifié.

---

## I. Pilotage de campagne

### I01. Vue d’avancement

**Canal :** Web. **Lot :** 3 en version simple, lot 6 pour le détail fin.

Biens constatés sur biens attendus, par campagne, site, bâtiment, mission et agent. Distinction présent, écart, non vu, inaccessible.

**Implications**

- Écran du point quotidien du chef de campagne. Il se lit sans export.
- Les chiffres viennent des constats synchronisés. H14 implique d’afficher « non synchronisé » à part, pour ne pas croire qu’une équipe n’a rien fait.
- Le superviseur voit son secteur. L’agent n’a pas cette vue consolidée : il a H02.

### I02. Missions non démarrées et en retard

**Canal :** Web. **Lot :** 3.

Liste des missions dont la date de début est passée sans constat, et de celles en retard au sens de G07.

**Implications**

- Donne la liste d’appel du matin. Sans elle, le chef de campagne ouvre les missions une par une.
- « Non démarrée » et « en retard » ne déclenchent aucune sanction automatique. Ils déclenchent une relance humaine (I03).
- Une mission téléchargée mais pas encore synchronisée ne doit pas rester « non démarrée » si l’appareil a signalé un début. Ce signalement fait partie du lot 5. Au lot 3 en ligne, le premier constat suffit.

### I03. Relances

**Canal :** Web. **Lot :** 6, avec un envoi manuel possible dès le lot 3 via A09.

Le chef de campagne ou le superviseur envoie un rappel ciblé : agents sans avancement, responsables de site avec locaux inaccessibles, qualificatifs en retard sur les écarts.

**Implications**

- Le rappel cite la mission et le reste à faire. Un message générique est ignoré.
- Chaque relance est tracée. Le PV peut mentionner les zones relancées si la direction le souhaite. Par défaut elle reste un outil de pilotage, pas une pièce contractuelle.
- À ne pas automatiser trop tôt. Une relance automatique quotidienne, mal réglée, fait désactiver les notifications.

### I04. Prolongation

**Canal :** Web. **Lot :** 5.

Reculer la date de fin d’une mission ou d’un site, avec motif. L’ancienne date reste dans l’historique. Les agents sont notifiés.

**Implications**

- Ne change ni la photo ni le périmètre.
- Le sponsor est informé si la date de fin de campagne elle-même bouge. Le seuil « qui peut prolonger » se règle dans A03 : chef de campagne pour une mission, sponsor pour la campagne.
- Des prolongations en chaîne signalent un périmètre mal simulé (F07). L’indicateur du nombre de prolongations est utile au retour d’expérience, au lot 6.

### I05. Suspension et reprise

**Canal :** Web. **Lot :** 5.

Suspendre une zone ou toute la campagne : site fermé, incident, déménagement imprévu. Motif et date de reprise prévue. Pendant la suspension, le mobile n’accepte plus de nouveau constat sur ce périmètre.

**Implications**

- Les constats déjà faits restent. La suspension n’annule pas la campagne (contrairement à G06).
- À la reprise, l’horloge de retard est ajustée selon la règle fixée dans le motif : exclusion des jours suspendus, ou non.
- Une suspension sert aussi à poser un mouvement de masse légitime (D06) sans fabriquer de faux écarts. Les deux actes restent distincts.

### I06. Réaffectation

**Canal :** Web. **Lot :** 3.

Changer le responsable ou les co-équipiers d’une mission non terminée. Les constats déjà saisis gardent leur auteur.

**Implications**

- Geste de pilotage courant : absence, mauvaise estimation de charge. Il est disponible dès le pilote.
- Réaffecter prévient l’ancien et le nouveau (A09) et retire la mission de l’appareil de l’ancien à la prochaine synchro.
- On ne réaffecte pas une mission signée. On la renvoie (I07) si elle doit être reprise.

### I07. Renvoi d’une mission signée

**Canal :** Web, réouverture sur mobile. **Lot :** 4.

Le superviseur renvoie une mission à l’agent avec un motif : zone incomplète, photos manquantes, local à revoir. La signature est levée. Les constats existants restent.

**Implications**

- Corrige sans demander à l’agent de refaire toute la zone.
- Chaque renvoi est tracé. Une mission renvoyée plusieurs fois apparaît dans le pilotage : problème de consigne ou de référentiel, pas seulement d’agent.
- Après entrée en clôture (K01), le renvoi n’est plus possible. On traite par écart et par réserve.

### I08. Avenant de périmètre

**Canal :** Web. **Lot :** 5.

Ajouter ou retirer un local ou une famille alors que la campagne est lancée. Motif, auteur, photo complémentaire pour les biens ajoutés, missions impactées. Les constats déjà faits ne sont pas réécrits.

**Implications**

- Voie unique pour « tant qu’on y est, faites aussi le sous-sol ». L’édition directe du périmètre lancé est refusée.
- Un retrait n’efface pas les constats déjà saisis. Il les marque « hors périmètre final » et le PV les mentionne.
- Les avenants répétés veulent dire que F04 a été bâclé. Leur nombre est un indicateur de qualité de préparation (Q07).

---

## J. Écarts et décisions

### J01. Ouverture automatique d’un écart

**Canal :** Web, à partir d’un constat mobile. **Lot :** 4.

Tout constat dont la présence, le local, l’état ou la quantité diffère de la photo ouvre un écart lié au constat. L’agent n’a pas un second formulaire à remplir.

**Implications**

- Un constat conforme n’ouvre rien. Le volume d’écarts reste gérable.
- L’écart cite la photo et le constat. On ne ressaisit pas les faits.
- Au lot 3, les différences sont déjà dans les constats. Le lot 4 leur donne une vie propre : responsable, statut, décision.

### J02. Types d’écarts

**Canal :** Web. **Lot :** 4.

Types : manquant, inaccessible, déplacé, excédent, état, identification (doublon ou double étiquette), entité (autre société, bailleur, prestataire), quantité.

**Implications**

- Le type est proposé à partir du constat et confirmé à la qualification (J03). Un inaccessible ne bascule en manquant que si le local a finalement été visité et le bien non vu.
- Le type « entité » évite de créer un bien qui n’appartient pas à l’entreprise (lien avec N04 et F15).
- Les rapports et le PV regroupent par type. Ajouter un type en cours de campagne mélangerait les cumuls. On le fait entre deux campagnes.

### J03. Qualification par le superviseur

**Canal :** Web. **Lot :** 4.

Le superviseur confirme le type, corrige une erreur manifeste (mauvais local saisi), ou renvoie le constat (I07). Il ne décide pas encore de la sortie d’actif.

**Implications**

- Sépare « ce que l’on a vu » et « ce que l’on décide ». Le contrôle interne s’appuie sur cette séparation.
- La qualification peut être groupée pour des écarts identiques d’une même mission, chaque écart gardant sa ligne.
- Délai de qualification : visible dans I01. Sans délai dans A07, la file s’allonge jusqu’à la veille du PV.

### J04. Décision du patrimoine

**Canal :** Web. **Lot :** 4.

Le responsable patrimoine choisit : mettre à jour le local ou le détenteur, créer le bien, lancer une recherche, proposer une sortie, rattacher à un doublon, classer sans suite. Motif obligatoire. La décision ne s’applique au référentiel qu’à la clôture (J11), sauf règle contraire explicitement paramétrée pour un type.

**Implications**

- Appliquer immédiatement rend le référentiel mouvant alors que d’autres agents comptent encore. Le cadrage retient l’application à la clôture.
- Une décision « en recherche » n’est pas un oubli : elle a un responsable et une date de revue (J07).
- Le sponsor voit les décisions au-dessus du seuil (J06) avant la signature du PV.

### J05. File finance

**Canal :** Web. **Lot :** 7. Le besoin est identifié dès le lot 4, la file outillée arrive avec P05.

Les décisions qui changent l’existence ou la valeur comptable (sortie, création à valoriser) attendent un traitement finance. Le patrimoine voit l’état : à transmettre, transmis, accepté, refusé.

**Implications**

- Tant que la file n’existe pas, ces décisions se listent dans le PV et se traitent hors outil. Le logiciel ne les marque pas « soldées ».
- Un refus finance ne réouvre pas la campagne. Il crée un mouvement ou une réserve dans le référentiel vivant, avec le motif finance.
- La finance ne modifie pas le constat. Elle répond à la décision.

### J06. Seuils d’escalade

**Canal :** Web. **Lot :** 4.

Selon A07 (montant, famille sensible, nombre de manquants), une décision doit être visée par le sponsor, et par la finance quand J05 existe.

**Implications**

- Le seuil se fige au lancement de la campagne, comme le modèle de constat.
- En dessous du seuil, le patrimoine décide dans le cadre de la politique. Cela évite d’envoyer trente chaises à la direction.
- Les familles « sécurité » et « informatique » peuvent remonter quel que soit le montant. C’est un choix de A07, à faire signer avant la première campagne à enjeux.

### J07. Mise en recherche

**Canal :** Web. **Lot :** 4.

Décision qui laisse l’écart ouvert après la campagne : responsable, date de revue, lieu probable. Le bien reste dans son statut actuel. Il apparaît dans les indicateurs d’écarts ouverts (Q05).

**Implications**

- Permet de clôturer la campagne sans prétendre que tout est soldé.
- À la date de revue, une notification part au responsable (A09). Sans suite, l’écart reste visible du sponsor.
- Une recherche qui aboutit produit un mouvement ou une sortie. Elle ne modifie pas le PV d’origine. Elle s’y réfère.

### J08. Classement sans suite

**Canal :** Web. **Lot :** 4.

Écarter un écart avec motif : affaire personnelle, bien de prestataire, consommable, erreur de scan corrigée. Le constat d’origine reste. Il ne produit ni création ni sortie.

**Implications**

- Le motif est obligatoire et listé au PV en annexe, au moins en nombre par motif. Sinon le classement sans suite devient la voie pour faire baisser les manquants.
- Réserver ce geste au superviseur confirmé par le patrimoine au-dessus d’un seuil de nombre.
- Un classement peut être rouvert tant que la campagne n’est pas close. Après, il tient avec le PV.

### J09. Rapprochement de doublon

**Canal :** Web. **Lot :** 4.

Rattacher une fiche provisoire ou un double code à un bien déjà connu. L’étiquette en trop part en invalidation (E03). Les deux historiques se lient.

**Implications**

- Cas fréquent après un import médiocre (P01) ou un double étiquetage.
- Le bien conservé est choisi explicitement. L’autre passe en sorti « doublon », pas en suppression.
- À faire avant la clôture pour que la photo de la campagne suivante n’attende plus qu’un seul objet.

### J10. Création depuis une fiche provisoire

**Canal :** Web. **Lot :** 4.

Transformer un « trouvé non répertorié » qualifié en vrai bien : identifiant définitif, famille, société, local constaté, détenteur. Une étiquette pourra être émise ensuite (E02).

**Implications**

- La création cite l’écart et la campagne. C12 la montrera.
- Si la valeur est inconnue, le bien naît sans valeur et la finance est sollicitée seulement si la famille l’exige (J06).
- Refuser la création équivaut à un classement sans suite (J08) ou à un type « entité ».

### J11. Application différée au référentiel

**Canal :** Web. **Lot :** 4.

À la clôture signée, les décisions acceptées génèrent les mouvements (D01) : transferts, créations, propositions de sortie. Un journal de report dit ce qui a été appliqué et ce qui attend encore la finance.

**Implications**

- Le référentiel d’après campagne est explicable ligne à ligne. On ne « recolle » pas un fichier à la main.
- Une décision « en recherche » n’engendre pas de mouvement.
- Si la signature du PV est refusée, rien n’est appliqué. Les décisions restent en projet.

### J12. Dossier d’écart

**Canal :** Web. **Lot :** 4.

Page unique : photo attendue, constat, photos, qualification, décision, pièces, auteurs et dates.

**Implications**

- C’est la pièce que l’audit ouvre. Elle évite de croiser cinq écrans sous la pression d’une clôture.
- Exportable avec le dossier de campagne (K09).
- Les commentaires successifs ne s’effacent pas. Le dernier état est affiché en tête, l’historique dessous.

---

## K. Clôture

### K01. Arrêt des constats

**Canal :** Web. **Lot :** 3.

Le chef de campagne fait passer la campagne « en clôture ». Le mobile n’accepte plus de nouveau constat. Les qualifications et décisions restent possibles.

**Implications**

- Geste distinct de la signature. Il fige les faits terrain avant le débat sur les écarts.
- Condition : missions signées ou annulées avec motif. Une mission simplement « oubliée » bloque.
- Revenir en arrière n’est pas prévu. Si un local doit vraiment être revu, on le fait avant cet acte, via I07.

### K02. Contrôles de complétude

**Canal :** Web. **Lot :** 3, enrichis au lot 4.

Avant de proposer le PV : plus de conflit de synchro ouvert (dès le lot 5), plus d’écart non qualifié (lot 4), chaque local inaccessible est revu ou accepté en non-couverture avec un nom.

**Implications**

- La liste des blocages est le plan de travail des derniers jours, plus utile qu’un bouton « clôturer » qui échoue sans explication.
- Accepter une non-couverture est une réserve (K04), pas un manquant.
- Le sponsor voit ces contrôles. Il ne découvre pas un étage oublié dans le PDF final.

### K03. Taux de couverture

**Canal :** Web. **Lot :** 3.

Indicateur figé à la clôture : biens attendus, constatés présents, déplacés, manquants, non couverts, excédents. En nombre, et en valeur si les droits et les données le permettent.

**Implications**

- La définition est stable d’une campagne à l’autre, sinon Q et la comparaison (K10) mentent. Elle vit dans A07 et se rappelle sur le PV.
- « Non couvert » n’entre pas au numérateur des manquants.
- Le taux se calcule sur la photo finale, avenants compris, avec une ligne qui isole l’effet des avenants.

### K04. Projet de procès-verbal

**Canal :** Web. **Lot :** 3.

Document généré : objectif, sponsor, périmètre, période, méthode, équipes, consigne en vigueur, couverture, synthèse des écarts, décisions, réserves, avenants. Annexes : locaux non visités, liste des écarts.

**Implications**

- Le projet est relisible avant signature. Les chiffres viennent des constats, ils ne sont pas ressaisis.
- Une réserve nomme un responsable. Une réserve sans nom n’est pas acceptée dans le projet.
- Le modèle de PV se valide avec le contrôle interne avant la première campagne réelle, pas après le premier export.

### K05. Signatures

**Canal :** Web. **Lot :** 3.

Signature du chef de campagne, du sponsor, et de la finance lorsque des sorties au-dessus du seuil sont proposées. Chaque signature est nominative, datée, et refuse ou accepte explicitement.

**Implications**

- Un refus renvoie le projet avec motif, sans effacer les constats. On corrige les décisions, pas les faits.
- L’ordre des signatures se fixe : chef de campagne, puis finance si elle est partie prenante, puis sponsor. Le PV n’est close qu’une fois l’ordre complet.
- La signature vaut verrou (K06). Il n’y a pas de signature « pour voir ».

### K06. Verrouillage

**Canal :** Web et mobile. **Lot :** 3.

Campagne close : constats, photo, décisions et PV ne sont plus modifiables. Les écrans passent en lecture.

**Implications**

- Une erreur découverte ensuite se corrige par un mouvement dans le référentiel vivant (D01) ou par une campagne de contrôle (S01), avec référence au PV.
- Le verrou inclut les pièces jointes du dossier. Remplacer une photo de constat après coup est refusé.
- C’est la condition pour que la campagne suivante puisse se comparer à celle-ci (K10).

### K07. Report dans le référentiel

**Canal :** Web. **Lot :** 4.

Application effective de J11 au moment où K05 est complet. Rapport de report : mouvements créés, créations, lignes encore en attente finance.

**Implications**

- Le patrimoine vérifie le rapport le jour même. Une anomalie de report se corrige par mouvement inverse motivé, pas en rouvrant la campagne.
- Les biens en recherche ne changent pas de local théorique.
- Sans ce report, les équipes continueraient d’exporter un tableur « corrigé » à côté du PV, et les deux divergeraient dès le lendemain.

### K08. Archivage

**Canal :** Web. **Lot :** 6.

Une campagne close peut être marquée archivée : elle sort des listes courantes, reste trouvable par l’audit, et reste utilisable pour la comparaison et la fraîcheur.

**Implications**

- Archiver n’est pas supprimer. La durée est celle de M05.
- Les indicateurs de fraîcheur continuent de lire les constats archivés. Sinon un bien inventorié il y a onze mois paraît « jamais vu ».
- L’archivage est un rangement. Il ne demande pas une nouvelle signature.

### K09. Exports de clôture

**Canal :** Web. **Lot :** 3.

Export du PV et des annexes (écarts, constats, couverture par local) dans un format transmissible au sponsor et à l’audit. L’export est un acte journalisé.

**Implications**

- L’export respecte le périmètre et le masquage des valeurs (C10). Un agent ne télécharge pas le PV consolidé.
- Le fichier exporté est une copie. La référence reste la campagne verrouillée dans l’outil.
- Les exports volumineux (photos) sont un lot séparé du PV texte, pour rester ouvrables.

### K10. Comparaison entre campagnes

**Canal :** Web. **Lot :** 6.

Sur un même périmètre, comparer deux campagnes closes : couverture, types d’écarts, biens manquants les deux fois, biens jamais revus.

**Implications**

- Nécessite K06 et des définitions stables (K03, J02).
- Sert au sponsor pour voir si le parc s’améliore, et à la préparation de la campagne suivante.
- Comparer une annuelle et un contrôle ciblé sans le dire mélange des périmètres. L’écran affiche les deux périmètres avant les chiffres.

---

## L. Occupation

### L01. Affectation d’un local à un service

**Canal :** Web. **Lot :** 7.

Dire quel service occupe un local, à partir d’une date. Le service est une donnée du référentiel, reliée à un centre de coût (L02).

**Implications**

- Distinct du détenteur d’un bien (C06). Un service peut occuper une salle dont les écrans sont détenus par un autre service.
- L’affectation prépare les demandes d’espace (L05) et la lecture « qui prévenir avant une campagne ».
- Elle n’est pas requise pour inventorier. La construire au lot 7 évite de bloquer la campagne pilote sur un organigramme incomplet.

### L02. Centre de coût

**Canal :** Web. **Lot :** 7.

Code de centre de coût, porté par le service occupant et, si la finance le souhaite, par le bien. Sert aux exports (P02) et à la lecture des surfaces.

**Implications**

- Le code vient de la finance. Assets Pro le stocke et le restitue. Il n’en crée pas la nomenclature comptable.
- Un mauvais code se propage dans tous les rapports d’occupation. La correspondance se valide sur un site avant généralisation.
- Visible des rôles patrimoine et finance, pas des agents d’inventaire.

### L03. Périodes et vacance

**Canal :** Web. **Lot :** 7.

L’occupation est une période. La fin de période laisse le local vacant, avec une date. L’historique des occupants reste consultable.

**Implications**

- Un local vacant n’est pas un local supprimé (B09). Il reste inventoriable si des biens y sont encore.
- La date de vacance alimente le taux (L04) et les demandes d’espace.
- Chevaucher deux occupants sur le même local et la même période est refusé. Une mise à disposition partagée se modélise comme un type d’occupation explicite, pas comme deux périodes superposées.

### L04. Taux d’occupation

**Canal :** Web. **Lot :** 7.

Par bâtiment et par site : locaux occupés sur locaux occupables, et capacité utilisée si B06 est renseignée. Les locaux exclus (technique, circulation) se paramètrent.

**Implications**

- La définition « occupable » se signe dans A07 avant de publier le chiffre à la direction. Sinon chaque site calcule à sa façon.
- Le taux ne se saisit pas à la main. Il se déduit de L01 et B06. Une saisie manuelle parallèle reviendrait au tableur.
- Un référentiel de surfaces incomplet affiche un taux « non calculable » plutôt qu’un zéro.

### L05. Demande d’espace

**Canal :** Web. **Lot :** 7.

Un service demande un local, une capacité ou un déménagement interne. Le patrimoine instruit : proposition de locaux vacants, acceptation, refus. L’acceptation crée ou prépare les affectations (L01) et, s’il y a des biens, un mouvement de masse (D06).

**Implications**

- Ouvre le logiciel aux occupants de façon cadrée. À ne pas livrer avant que les locaux et les vacances soient justes, sinon la première demande détruit la crédibilité.
- Le circuit reste léger : demande, instruction, décision. Ce n’est pas un outil de projet immobilier.
- Chaque demande liée à une campagne en cours sur ces locaux est signalée au chef de campagne (D04, I05).

### L06. Historique d’occupation

**Canal :** Web. **Lot :** 7.

Pour un local : qui l’a occupé, sur quelles périodes, avec quels motifs de changement.

**Implications**

- Utile à l’audit et à la compréhension d’un bien « déplacé » plusieurs fois.
- Distinct de l’historique du lieu physique (B11) et de l’historique des biens (D07). Les trois se croisent sur la fiche local, sans se confondre.
- Soumis à la même conservation que le reste du référentiel (M05).

---

## M. Documents

### M01. Pièces jointes par objet

**Canal :** Web. **Lot :** 7. Les photos de constat, elles, arrivent dès H10.

Attacher un fichier à une société, un site, un bâtiment, un local, un bien, un bail ou une campagne : nom, type, date, auteur.

**Implications**

- Un seul mécanisme pour tous les objets. Des mécanismes séparés divergent dès le deuxième écran.
- Le droit de voir la pièce est le droit de voir l’objet (A04).
- La taille et les types de fichiers acceptés se paramètrent. Le PV et ses annexes restent des exports (K09), pas des pièces rescannées sans lien.

### M02. Plans d’étage

**Canal :** Web. **Lot :** 7.

Déposer le plan d’un niveau, le consulter pendant la préparation des missions, et s’en servir comme repère visuel. Le plan ne porte pas, au départ, de points cliquables par local.

**Implications**

- Un plan muet déjà utile au chef de campagne pour découper les zones (B07). Le plan interactif, où chaque local est une zone cliquable, est une évolution ultérieure lourde.
- Le plan a une date. Un plan périmé affiché pendant une campagne se note dans la consigne.
- Les plans sont souvent des fichiers lourds et parfois confidentiels. Le périmètre de droits des bâtiments s’applique.

### M03. Dates de validité

**Canal :** Web. **Lot :** 7.

Sur un diagnostic, un contrôle réglementaire ou une assurance : date de fin de validité, bâtiment ou équipement concerné.

**Implications**

- Transforme la pièce jointe en échéance (M04). Sans date, le document est une archive morte.
- Le patrimoine reste responsable de déposer le bon document. Le logiciel ne vérifie pas le contenu juridique du PDF.
- Un contrôle expiré n’empêche pas, à lui seul, une campagne d’inventaire. Il apparaît sur le tableau de bord du site.

### M04. Échéancier et alertes

**Canal :** Web. **Lot :** 7.

Liste des validités qui arrivent à échéance sous 90 jours, par site, avec notification au responsable de site et au patrimoine.

**Implications**

- Le délai de 90 jours vit dans A07.
- L’alerte ne crée pas le nouveau contrat. Elle crée une tâche de renouvellement, soldée quand une nouvelle pièce avec une nouvelle date est déposée.
- Tenir cet échéancier suppose une discipline de dépôt. Un échéancier vide alors que les contrôles existent en armoire donne une fausse tranquillité. Le démarrage se fait site pilote par site pilote.

### M05. Durée de conservation

**Canal :** Web, règle transverse. **Lot :** 6.

Paramètre de politique : combien de temps restent consultables les campagnes, photos, PV, journaux et biens sortis. Passé le délai, l’archivage suit la règle fixée avec l’audit (consultation restreinte ou sortie du périmètre courant).

**Implications**

- La durée est une décision juridique et d’audit, pas un réglage d’administrateur seul. Elle se note dans A07 après accord.
- Les indicateurs de fraîcheur ont besoin des constats sur au moins N mois. La conservation ne peut pas être plus courte que la politique d’inventaire.
- Supprimer « pour faire de la place » en dehors de cette règle est refusé aux métiers.

---

## N. Baux et mises à disposition

### N01. Fiche contrat d’occupation

**Canal :** Web. **Lot :** 7.

Bail, convention ou mise à disposition : type, bailleur, preneur, site ou bâtiment lié, dates, préavis, référence de loyer si la direction veut la voir ici.

**Implications**

- Le logiciel suit le contrat et ses échéances. Il ne facture pas, ne quittance pas et ne gère pas le contentieux.
- Le preneur ou le bailleur peut être une société du groupe (B01) ou un tiers identifié par son nom et sa référence.
- Visible du patrimoine et de la finance, pas des agents d’inventaire.

### N02. Avenants et préavis

**Canal :** Web. **Lot :** 7.

Un avenant modifie une date, une surface ou un loyer en gardant le contrat d’origine. La date de préavis alimente M04.

**Implications**

- L’historique contractuel reste lisible. Écraser la fiche bail à chaque négociation empêche de comprendre une occupation passée (L06).
- Une alerte de préavis manquée est le risque principal. Elle se traite comme M04, avec un responsable nommé sur la fiche.
- Le montant de loyer, s’il est saisi, suit les mêmes restrictions de visibilité que C10.

### N03. Lien au bâtiment et aux locaux

**Canal :** Web. **Lot :** 7.

Le contrat pointe vers un bâtiment ou une liste de locaux. Depuis le bâtiment, on voit le contrat en cours. Depuis le contrat, on voit les locaux couverts.

**Implications**

- Un local sans contrat alors que le bâtiment est en location apparaît dans la fiabilisation, au même esprit que C08.
- La fin de contrat ne archive pas seule les locaux. Le patrimoine confirme la restitution, puis les statuts de lieu évoluent (B09).
- Deux contrats actifs sur le même local sont signalés. Ce peut être légitime (bail + convention de sous-occupation) si les types sont différents.

### N04. Biens hors patrimoine de l’entreprise

**Canal :** Web, effet en campagne. **Lot :** 7 pour la fiche, déjà anticipé par F15 et J02.

Marquer un équipement présent sur site comme appartenant au bailleur ou à un prestataire, pour qu’il ne soit pas proposé à la création lors d’un inventaire.

**Implications**

- La consigne (F15) et le type d’écart « entité » couvrent le cas dès le lot 4, même sans fiche contrat.
- La fiche évite de redécouvrir les mêmes extérieurs à chaque campagne.
- Un bien ainsi marqué n’entre pas dans la photo. S’il est scanné par erreur, la résolution le dit.

### N05. Mise à disposition entre sociétés du groupe

**Canal :** Web. **Lot :** 7.

Convention interne : la société A possède, la société B occupe. Le bien garde sa société propriétaire (C06). Le site montre l’occupant.

**Implications**

- Évite les « transferts de propriété » fictifs faits seulement parce qu’un service a déménagé dans une autre filiale.
- Les droits de campagne de la société occupante permettent de constater. La décision de sortie reste à la société propriétaire et à sa finance.
- À ne pas simplifier en changeant la société propriétaire lors d’un déménagement interne. D02 a un type dédié si la propriété change vraiment.

---

## O. Exploitation courante

### O01. Signalement hors campagne

**Canal :** Web et mobile. **Lot :** 7.

Entre deux inventaires, un agent autorisé ou un responsable de site signale un bien dégradé, introuvable ou trouvé. Le signalement crée une demande pour le patrimoine. Il ne modifie pas la fiche tant qu’il n’est pas accepté.

**Implications**

- Maintient le référentiel vivant. Sans cela, toute anomalie attend la campagne annuelle et la photo part déjà fausse.
- Distinct d’un constat de campagne. Si une campagne est ouverte sur ce bien, le signalement est refusé et la personne est renvoyée vers la mission, pour ne pas créer deux vérités (D04).
- Le traitement accepté devient un mouvement (D01) ou une mise en recherche.

### O02. Demande d’intervention légère

**Canal :** Web. **Lot :** 7.

Sur un équipement, ouvrir une demande : panne, maintenance, contrôle. Statuts simples : ouverte, prise en charge, soldée. Le lien avec un outil de maintenance déjà en place peut être une référence externe, pas un second moteur de planification.

**Implications**

- Assets Pro n’est pas une GMAO. Pas d’ordres de travail détaillés, pas de stock de pièces, pas de planning de techniciens. Le tenir ainsi évite un produit double.
- Une demande « hors service » peut proposer le statut en réparation (C05), que le patrimoine confirme.
- Si l’entreprise a déjà un outil de maintenance, O02 se réduit à stocker la référence de la demande externe sur la fiche bien.

### O03. Équipement sous contrat de maintenance

**Canal :** Web. **Lot :** 7.

Lier un bien technique ou de sécurité à un contrat : prestataire, période, référence. Sert à la consigne d’inventaire (ne pas confondre avec un bien sans contrat) et à l’échéancier (M04).

**Implications**

- Le contrat explique des présences « en trop » ou des remplacements faits par le prestataire entre deux campagnes.
- Visible du patrimoine. L’agent voit seulement, pendant la campagne, l’information prévue par la consigne.
- Ne remplace pas la gestion d’achats du contrat. Il en garde l’identité et les dates.

---

## P. Échanges de données

### P01. Import initial avec rapport

**Canal :** Web. **Lot :** 2.

Charger le fichier existant (tableur ou export de l’outil actuel) : sociétés, lieux, biens. Chaque ligne est acceptée, acceptée avec réserve, ou rejetée. Le rapport est conservé. Rien n’est corrigé en silence.

**Implications**

- C’est le pont entre l’existant et Assets Pro. Sans lui, la saisie manuelle du parc empêche toute campagne réelle.
- Les réserves alimentent C08. Les rejets restent téléchargeables pour correction et second passage.
- Un jeu d’essai sur un bâtiment précède l’import général. L’import général est un acte daté, réservé à l’administrateur fonctionnel, journalisé.

### P02. Export du référentiel

**Canal :** Web. **Lot :** 2.

Exporter les lieux ou les biens filtrés, dans un format tabulaire, avec les colonnes autorisées par le rôle. L’export est journalisé.

**Implications**

- Sert à la finance, à l’audit et aux reprises. Il reprend les filtres de C07 pour qu’une liste à l’écran et une liste exportée se correspondent.
- Les valeurs (C10) ne sortent que pour les rôles autorisés.
- Un export n’est pas une photo de campagne. Le PV ne se fabrique pas en recollant des exports successifs.

### P03. Export des écarts

**Canal :** Web. **Lot :** 4.

Exporter les écarts d’une campagne, leur type, leur statut de décision et, selon les droits, la valeur. Utile tant que la file finance (P05) n’est pas branchée, et comme annexe du PV.

**Implications**

- Même règles de droits que P02.
- L’export d’une campagne non close porte la mention « provisoire ». Seul l’export après K06 est une pièce stable.
- Les photos ne sont pas dans le tableur. Elles restent dans le dossier d’écart (J12) et dans K09.

### P04. Réconciliation des identifiants

**Canal :** Web. **Lot :** 7.

Faire correspondre l’identifiant Assets Pro, le code étiquette et la référence comptable (C10). Signaler les biens sans référence, et les références comptables présentes dans un fichier finance mais inconnues du patrimoine.

**Implications**

- C’est le cœur du lien avec la finance, avant même d’envoyer des décisions.
- Une référence comptable ambiguë (deux biens, un numéro) bloque la transmission (P05) sur ces lignes.
- Le travail de réconciliation est un chantier métier, souvent aussi long que l’étiquetage. Le logiciel le rend visible. Il ne le devine pas.

### P05. Transmission des décisions à la finance

**Canal :** Web. **Lot :** 7.

Envoyer les décisions de création, de transfert significatif ou de sortie, une fois le PV signé : identifiants, motif, valeur connue, campagne d’origine. Le canal exact (fichier, ou échange avec l’outil finance) se choisit avec la DSI et la finance.

**Implications**

- On transmet une décision qualifiée, pas le stock complet des constats conformes.
- Une décision transmise n’est plus modifiable. Un changement ultérieur est une nouvelle décision.
- Tant que le canal n’est pas choisi, J05 fonctionne comme une file interne et P03 comme le courrier de sortie.

### P06. Retour de traitement finance

**Canal :** Web. **Lot :** 7.

La finance renvoie : accepté, refusé, ou accepté sous un autre identifiant. Le statut de la ligne (J05) et, en cas d’acceptation de sortie, le statut du bien (C05) se mettent à jour. Un refus exige un motif.

**Implications**

- Le patrimoine voit le retour sans accéder à l’outil comptable.
- Un refus laisse le bien « proposé à la sortie » ou le ramène « en service », selon le motif, par un mouvement tracé.
- Aucun retour n’altère le PV ni la photo.

### P07. Modèles de fichiers

**Canal :** Web. **Lot :** 2.

Modèles téléchargeables pour l’import des lieux et des biens : colonnes attendues, exemples, règles (codes uniques, familles connues).

**Implications**

- Réduit les allers-retours du premier chargement. Le rapport P01 reste la référence en cas d’écart.
- Le modèle évolue si la fiche évolue. Un import utilise la version de modèle indiquée dans le fichier.
- Les modèles ne contiennent pas de données réelles d’un autre site.

---

## Q. Pilotage permanent

### Q01. Tableau de bord direction

**Canal :** Web. **Lot :** 6.

Vue groupe ou société : fraîcheur du parc, campagnes en cours, couverture de la dernière campagne close, écarts ouverts au-dessus du seuil, sites jamais inventoriés.

**Implications**

- Peu d’indicateurs, ceux du cadrage. Une page supplémentaire de graphiques se justifie seulement si une décision s’y prend.
- Tous les chiffres respectent A04. Un directeur de filiale voit sa société.
- Les définitions affichées en info-bulle sont celles de K03 et Q04, pour qu’une réunion ne reparte pas de zéro.

### Q02. Tableau de bord patrimoine

**Canal :** Web. **Lot :** 6.

File de travail : données à fiabiliser (C08), écarts en recherche arrivés à date (J07), étiquettes à réimprimer, campagnes à préparer, décisions non encore reportées.

**Implications**

- C’est l’écran d’ouverture du responsable patrimoine, orienté action, complémentaire de Q01 qui est orienté lecture.
- Chaque ligne ouvre l’objet concerné. Un indicateur sans lien vers la liste est un affichage mort.
- Le contenu dépend des lots déjà livrés. Au lot 3, une version minimale montre surtout l’avancement de la campagne pilote (I01).

### Q03. Tableau de bord de site

**Canal :** Web. **Lot :** 6.

Pour le responsable de site : ses locaux, les missions en cours sur son site, les inaccessibilités, les biens sans local de son périmètre, plus tard ses échéances (M04).

**Implications**

- Donne au responsable de site une raison d’ouvrir l’outil entre deux campagnes. Sinon son rôle se limite à recevoir un courriel le jour du lancement.
- Il ne voit pas les valeurs ni les décisions finance.
- Le périmètre est le sien (B10, A04). Un site sans responsable nommé n’a pas ce tableau : la donnée manque en amont.

### Q04. Fraîcheur de l’inventaire

**Canal :** Web. **Lot :** 6.

Part des biens en service dont le dernier constat date de plus de N mois, N venant de A07. Découpage par site et par famille. Liste des biens concernés.

**Implications**

- C’est l’indicateur qui transforme l’inventaire annuel en politique continue. Il propose le périmètre d’une campagne tournante (F02).
- Un bien jamais constaté compte comme non frais, pas comme conforme.
- N se décide avec la direction. Le changer décale d’un coup toute la lecture. Le changement est daté et l’ancien N reste lisible.

### Q05. Écarts et sorties encore ouverts

**Canal :** Web. **Lot :** 6.

Après les campagnes : recherches non revenues, sorties proposées non acceptées par la finance, créations sans étiquette.

**Implications**

- Empêche le PV signé de devenir un classeur fermé pendant que les manquants restent sans suite.
- Chaque ligne a un responsable et une date. Une ligne sans responsable n’aurait pas dû passer la clôture (J07).
- Alimente Q01 pour la partie au-dessus du seuil, et Q02 pour le reste.

### Q06. Filtres de périmètre sur les indicateurs

**Canal :** Web. **Lot :** 6.

Société, site, famille, période : les mêmes filtres sur Q01 à Q05 et sur les exports. Le filtre ne permet pas de sortir de A04.

**Implications**

- Une définition d’indicateur qui changerait selon l’écran ferait douter de tous les chiffres. Le filtre restreint la population, il ne change pas la formule.
- Le filtre actif est visible et se retrouve dans l’export.
- Mémoriser le dernier filtre de l’utilisateur accélère le quotidien. Le tableau direction s’ouvre, lui, sur le périmètre complet autorisé, pour ne pas masquer un site.

### Q07. Rapport standard

**Canal :** Web. **Lot :** 6.

Rapport périodique généré : fraîcheur, campagnes de la période, couverture, écarts ouverts, avenants, locaux non couverts. Destiné au sponsor et à l’audit.

**Implications**

- Complète le PV (K04), qui est ponctuel, par une lecture dans le temps.
- Le rapport est daté et conservé (M05). Le régénérer plus tard avec des règles nouvelles est une nouvelle édition, pas une réécriture de l’ancienne.
- Il se construit à partir de Q01 et K10. Pas de chiffres saisis pour « faire joli ».

---

## R. Espace détenteur

### R01. Consultation de ce qui m’est affecté

**Canal :** Web. **Lot :** 7.

Un détenteur ou un responsable de service voit les biens et, si L01 existe, les locaux rattachés à son service. Lecture seule.

**Implications**

- Première condition pour qu’un service signale un départ de matériel au lieu d’attendre l’inventaire.
- La liste n’est crédible qu’après fiabilisation des détenteurs (C06). La livrer trop tôt produit des contestations sur des données encore fausses.
- Pas de valeurs comptables sur cet écran (C10).

### R02. Déclaration de déplacement

**Canal :** Web. **Lot :** 7.

Le détenteur déclare qu’un bien de sa liste a changé de local. Cela crée une demande (D05), pas un mouvement immédiat.

**Implications**

- Le patrimoine confirme après contrôle, surtout si une campagne est proche : un flot de déclarations la veille du gel fausse la préparation.
- La déclaration cite le local de destination, qui doit exister (B05).
- Elle réduit les écarts « déplacé » de la campagne suivante, à condition que les demandes soient réellement instruites. Une file non lue est pire qu’une absence de déclaration.

### R03. Déclaration de disparition ou de découverte

**Canal :** Web. **Lot :** 7.

Le détenteur signale un bien absent de son local, ou un bien présent qui n’est pas dans sa liste. Même circuit que O01, avec le vocabulaire du service occupant.

**Implications**

- Une disparition déclarée n’est pas un manquant de PV. Elle devient manquant seulement si une campagne la constate, ou sortie si le patrimoine et la finance le décident.
- La découverte rejoint la logique H08 / J10, hors campagne.
- Identité du déclarant obligatoire (A01). Les déclarations anonymes ne sont pas acceptées : elles ne s’instruisent pas.

### R04. Suivi de ma déclaration

**Canal :** Web. **Lot :** 7.

Le déclarant voit l’état : reçue, en instruction, acceptée, refusée, et le motif de refus.

**Implications**

- Sans retour, les déclarations s’arrêtent au bout de deux essais et le référentiel redevient un outil réservé aux seuls gestionnaires.
- Le refus est un acte tracé du patrimoine.
- Le déclarant ne voit pas le dossier d’écart des autres services.

---

## S. Contrôle

### S01. Campagne de contrôle

**Canal :** Web et mobile. **Lot :** 6.

Campagne de type contrôle, dont le périmètre est tiré d’une campagne close : une zone, une famille, ou les biens qui avaient un écart. Elle a sa propre photo, prise au moment du contrôle.

**Implications**

- Sert à vérifier qu’une équipe ou un site n’a pas constaté trop vite. Le résultat se compare à la campagne d’origine (K10) sans la rouvrir.
- Le contrôle est lui-même une campagne : F, G, H, J, K s’appliquent. On ne crée pas un mini-processus parallèle.
- Le PV de contrôle cite le PV contrôlé. Les écarts nouveaux suivent le circuit normal.

### S02. Échantillonnage

**Canal :** Web. **Lot :** 6.

Aider à constituer le périmètre d’un contrôle : tirer un nombre ou un pourcentage de biens par site et par famille, avec la liste exacte retenue et la règle utilisée.

**Implications**

- La liste tirée est figée dans la photo. Relancer le tirage après coup est un nouvel échantillon, pas une correction invisible.
- La règle (par exemple 5 % par famille et par site, minimum dix biens) se note dans la consigne et dans le PV de contrôle.
- L’échantillon est une aide au contrôle interne. Il ne remplace pas une campagne annuelle quand la politique exige une couverture complète.

### S03. Espace auditeur

**Canal :** Web. **Lot :** 1 pour l’accès en lecture, lot 6 pour la navigation dans les campagnes closes.

L’auditeur consulte référentiel, journal (A06), campagnes closes, photos, PV et dossiers d’écarts, sans action d’écriture, dans son périmètre.

**Implications**

- Le rôle existe dès le lot 1 pour que les premières fiches naissent sous un regard possible. La matière utile (PV, photos) arrive avec les campagnes.
- Aucun bouton d’export supplémentaire : il utilise P02, P03 et K09, et chaque export reste journalisé.
- Un auditeur externe reçoit un compte nominatif à durée limitée (A01, A05), pas un compte générique « audit ».

---

## Hors du produit

Ces sujets sont souvent associés à un logiciel « complet » de patrimoine. Les laisser de côté est une décision, pas un oubli.

| Sujet | Pourquoi il n’est pas une fonctionnalité d’Assets Pro |
| --- | --- |
| Comptabilité des immobilisations | Amortissements, écritures, plans d’amortissement restent dans l’outil finance. Assets Pro transmet des décisions (P05) et conserve une référence (C10). |
| Quittancement et contentieux des baux | N01 suit le contrat et le préavis. La facturation des loyers est un logiciel financier. |
| GMAO complète | Ordres de travail, stocks de pièces, planning de techniciens. O02 reste un signalement léger ou un lien vers l’outil déjà en place. |
| Maquette BIM et jumeau numérique | M02 dépose un plan. Le lien géométrique local par local est une autre catégorie de projet. |
| Inventaire automatique par capteurs ou RFID de masse | E01 prépare un code lu par caméra. Un portique RFID changerait le terrain, le matériel et la preuve. À étudier seulement après des campagnes manuelles fiables. |
| Annuaire RH, paie, organigramme complet | On référence un service, un détenteur et un centre de coût. On ne gère pas les salariés. |
| Contrôle d’accès physique, badges et clés | B10 décrit les consignes. Le système de sûreté qui ouvre les portes reste à part. |
| Réservation de salles | L’occupation (L01) dit qui est affecté. Elle ne gère pas les créneaux de réunion. |

Reprendre l’un de ces sujets plus tard se fait comme un nouveau catalogue, avec ses propres implications. On ne l’ajoute pas en silence dans un écran existant.

---

## Lecture pour arbitrage

Trois paquets, pour la discussion avec le directeur.

**Indispensable pour que la première campagne existe.** A01 à A08, B01 à B11, C01 à C12, D01 à D04 et D07, E01 et E06 en version simple, F01 à F16, G01 à G04, G06, G07, H01 à H13 et H16, I01, I02, I06, K01 à K06 et K09, P01, P02, P07, S03 en lecture. Le circuit d’écarts riche (J) peut être simplifié sur le pilote, à condition que les constats non conformes soient quand même enregistrés et listés.

**Nécessaire pour que le logiciel soit complet au sens du cadrage.** Le reste du catalogue : terrain hors connexion et étiquettes (E02 à E05, H14, H15, G05, I04, I05, I08), écarts outillés (J), report dans le référentiel (K07), pilotage (Q, K08, K10, S01, S02), puis occupation, documents, baux, échanges finance, espace détenteur (L, M, N, O, P04 à P06, R, D05, D06, B12).

**À confirmer avant de les promener comme acquises.** Visibilité des valeurs (C10), seuil finance (J06, A07), baux dès le premier budget (N), ouvertures aux occupants (R, L05), et toute ligne du tableau « hors du produit ».

Une fonctionnalité retenue se désigne par son identifiant. Une fonctionnalité reportée le dit aussi : elle reste dans le catalogue, avec son lot, et elle n’entre pas dans le périmètre de la prochaine construction.
