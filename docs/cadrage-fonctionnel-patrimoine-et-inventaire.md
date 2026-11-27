# Assets Pro — Cadrage fonctionnel

Gestion du patrimoine immobilier et campagnes d’inventaire, pour une grande entreprise.

Ce document sert à choisir les idées, les fonctionnalités et l’ordre dans lequel les construire. Il ne décrit pas l’implémentation technique. Il est écrit pour être relu avec la direction, le patrimoine, les équipes terrain et, le moment venu, la finance.

Le détail de chaque fonctionnalité, avec ses implications, est dans `docs/catalogue-fonctionnalites.md`. Les tables de la base sont dans `docs/modele-de-donnees-tables.md`.

---

## 1. Intention du produit

Assets Pro est le système dans lequel l’entreprise sait, à tout moment :

- quels biens immobiliers et quels biens rattachés elle possède ;
- où ils se trouvent, qui en répond, dans quel état ils sont ;
- si ce que dit le référentiel correspond encore à ce qui est réellement sur le terrain.

La campagne d’inventaire est le moment où cette correspondance est vérifiée, de façon organisée, datée et opposable. Le reste du logiciel existe pour que cette campagne soit préparable, lançable, exécutable et closable sans repartir d’un fichier Excel à chaque fois.

Trois applications sont déjà prévues. Chacune a un rôle précis.

| Application | Rôle |
| --- | --- |
| Administration web (`admin_assets_pro`) | Référentiel, préparation, lancement, pilotage, validation, clôture, reporting |
| Application mobile (`assets_pro_mobile`) | Exécution terrain : missions, scan, constats, photos, travail hors connexion |
| API (`api_assets_pro`) | Règles communes, droits, historique, synchronisation entre le web et le mobile |

Le web décide et pilote. Le mobile constate. L’API garantit qu’un constat terrain et une décision de bureau parlent du même bien, avec la même règle.

---

## 2. Ce que le logiciel couvre

Dans une grande entreprise, « biens immobiliers » désigne deux couches qu’il faut tenir ensemble.

**Le patrimoine immobilier.** Terrains, sites, bâtiments, niveaux, locaux, parkings, archives, locaux techniques. C’est la structure physique de l’entreprise : adresses, surfaces, usage, occupation, responsable de site.

**Les biens rattachés.** Mobilier, matériel informatique, équipements techniques, matériel de sécurité, matériel roulant affecté à un site. Ce sont eux que l’on compte, étiquette et recherche lors d’une campagne. Chacun est localisé dans un local du patrimoine.

Un bâtiment est à la fois un bien immobilier (fiche patrimoine, surfaces, occupation) et le contenant des biens que l’on inventorie. Les deux fiches existent. Elles ne se confondent pas.

Le logiciel devient « complet » lorsqu’il couvre le cycle suivant, pas lorsqu’il accumule des modules isolés :

1. Décrire l’organisation et les lieux.
2. Décrire les biens et leurs mouvements.
3. Préparer une campagne sur un périmètre gelé.
4. La lancer, avec des missions affectées.
5. Constater sur le terrain.
6. Qualifier les écarts et décider.
7. Clôturer, signer, mettre à jour le référentiel.
8. Piloter dans la durée : fraîcheur de l’inventaire, occupation, écarts ouverts.

Les baux, la maintenance et le lien comptable font partie d’un logiciel complet. Ils viennent après le cycle d’inventaire, parce qu’une campagne ne peut pas s’appuyer sur un référentiel qui n’existe pas encore.

---

## 3. Acteurs

| Acteur | Ce qu’il vient faire dans le logiciel |
| --- | --- |
| Direction du patrimoine | Fixer la politique d’inventaire, arbitrer les écarts sensibles, signer les procès-verbaux, lire la situation du parc |
| Chef de campagne | Préparer, faire valider, lancer, suivre, relancer, proposer la clôture. C’est le pilote opérationnel d’une campagne |
| Superviseur de site ou de zone | Qualifier les constats de son secteur, débloquer un local inaccessible, réaffecter une mission |
| Agent d’inventaire | Exécuter les missions sur le mobile : scanner, constater, photographier, signaler |
| Responsable de site | Préparer l’accès, informer les occupants, confirmer qu’une zone était visitable |
| Occupant ou service affectataire | Savoir ce qui lui est affecté. Déclarer un déplacement ou une disparition entre deux campagnes |
| Finance / immobilisations | Recevoir les écarts qui changent la valeur ou l’existence comptable d’un bien. Décider des sorties d’actif |
| Administrateur fonctionnel | Paramétrer familles de biens, modèles de constat, rôles, sociétés, seuils |
| Audit et contrôle | Lire l’historique, les campagnes closes et les justificatifs, sans pouvoir les modifier |

Un même salarié peut cumuler deux rôles sur des périmètres différents. Les droits se définissent par rôle **et** par périmètre (société, site, campagne), jamais par un accès global « à tout le parc » accordé par défaut.

---

## 4. Organisation fonctionnelle

Le produit se range en huit domaines. L’ordre ci-dessous est aussi l’ordre de dépendance : un domaine du bas s’appuie sur ceux du dessus.

```text
1. Identité, sociétés, rôles
2. Lieux            sites → bâtiments → niveaux → locaux
3. Biens            fiches, familles, statuts, mouvements, étiquettes
4. Campagnes        préparation, lancement, missions, constats, écarts, clôture
5. Pilotage         tableaux de bord, relances, rapports, procès-verbal
6. Occupation       quel service utilise quel local
7. Documents        plans, diagnostics, baux, photos, PV
8. Passerelles      import initial, export, lien futur avec la comptabilité
```

Menus proposés pour l’administration web :

- Tableau de bord
- Patrimoine : sociétés, sites, bâtiments, locaux
- Biens : fiches, familles, mouvements, étiquettes
- Campagnes : préparation, lancement, suivi, écarts, clôture
- Équipes
- Rapports
- Paramétrage

Écrans proposés pour le mobile, volontairement peu nombreux :

- Mes missions
- Constat (scan ou choix dans la liste)
- Bien trouvé non attendu
- Anomalie et photo
- Avancement de ma mission
- Synchronisation

---

## 5. La campagne d’inventaire

### 5.1 À quoi sert une campagne

Une campagne est une opération datée, limitée dans l’espace et dans les types de biens, dont le résultat est un constat comparé à une photo du référentiel.

Elle répond à une question précise, choisie avant le lancement. Exemples de questions utiles :

- Le parc entier est-il toujours présent, pour l’inventaire annuel ?
- Ce site repris après une fusion correspond-il au fichier que l’on nous a transmis ?
- Le mobilier de ces trois bâtiments est-il encore dans les locaux indiqués, avant un déménagement ?
- Les équipements techniques et de sécurité de ce site sont-ils présents et en état de service ?
- Le tiers du parc prévu cette année dans l’inventaire tournant a-t-il été vu ?

Mélanger deux questions dans la même campagne produit des constats impossibles à interpréter. Une campagne a un objectif, un périmètre, une méthode et une date de fin.

Types de campagne à prévoir dans le paramétrage :

| Type | Usage |
| --- | --- |
| Annuelle | Couverture large, souvent attendue par le contrôle interne |
| Tournante | Une partie du parc à chaque fois, avec une règle de fraîcheur (chaque bien vu au moins une fois tous les N mois) |
| Ciblée | Une famille (informatique, mobilier, technique) ou un bâtiment |
| De reprise | Ouverture d’un site, fusion, nouveau référentiel |
| D’entrée / sortie | Avant et après un déménagement |
| De contrôle | Zone ou famille déjà inventoriée, pour vérifier la qualité |

### 5.2 Les états d’une campagne

Une campagne n’est pas « ouverte ou fermée ». Elle passe par des états, et chaque état autorise des actions différentes.

```text
Brouillon
   → préparée
      → prête à lancer
         → lancée
            → en cours
               → en clôture
                  → close
                     → archivée

Depuis « prête à lancer » ou « lancée », on peut revenir en préparation
si le lancement est annulé avant tout constat.

Depuis « en cours », on peut suspendre, puis reprendre.
Une campagne close ne se rouvre pas : une reprise est une nouvelle campagne,
qui s’appuie sur le procès-verbal précédent.
```

| État | Sens | Ce qui est encore modifiable |
| --- | --- | --- |
| Brouillon | Idée en cours de montage | Tout |
| Préparée | Périmètre, équipes et missions existent | Missions, consignes, dates. Le périmètre change avec une trace |
| Prête à lancer | La checklist de lancement est verte | Uniquement ce qui ne casse pas la checklist |
| Lancée | Les agents ont reçu leurs missions, le référentiel de la campagne est gelé | Constats. Le périmètre ne bouge que par avenant |
| En cours | Au moins un constat est saisi | Constats, réaffectations, prolongations |
| Suspendue | Le terrain est en pause (déménagement, site fermé, incident) | Motif et date de reprise |
| En clôture | Plus de nouveau constat. On qualifie les écarts et on rédige le PV | Décisions sur écarts, commentaires de clôture |
| Close | PV signé, constats verrouillés | Consultation, exports |
| Archivée | Conservée pour l’audit et la comparaison | Consultation |

### 5.3 Préparation

La préparation est le travail du chef de campagne dans l’administration web, avant que quiconque sorte un téléphone. Elle se conduit dans cet ordre.

**1. Cadrer l’objectif**

- Nom de la campagne, type, société concernée.
- Objectif en une phrase, lisible par les agents.
- Date de début souhaitée, date de fin, et ce qui se passe en cas de dépassement (prolongation soumise à qui).
- Sponsor : la personne de la direction du patrimoine qui pourra signer le PV.

**2. Choisir le périmètre**

Le périmètre a trois filtres, qui se combinent.

- Filtre de lieu : sociétés, sites, bâtiments, niveaux, locaux. On peut exclure un local (travaux, zone dangereuse, logement de fonction).
- Filtre de biens : familles incluses, statuts inclus (en service, en stock, en prêt), statuts exclus (déjà sorti, en commande non livrée).
- Filtre de méthode : biens étiquetés seulement, ou aussi les biens sans étiquette. Seuil éventuel (par exemple les biens suivis individuellement, les lots de petit mobilier étant comptés en quantité).

Le logiciel affiche immédiatement le résultat du filtre : nombre de locaux, nombre de biens attendus, valeur totale concernée, part de biens sans étiquette, part de biens sans local, part de biens dont le dernier constat date de plus de X mois. Ces chiffres servent à décider si le périmètre est réaliste avant d’affecter des équipes.

**3. Geler la photo du référentiel**

Au moment où le périmètre est validé, le logiciel prend une photo : pour chaque bien attendu, le code, la désignation, la famille, le local théorique, le détenteur, l’état connu, la quantité, la valeur, le numéro de série, la présence d’une étiquette.

Les constats de la campagne se comparent à cette photo, et non au référentiel vivant. Sinon, un transfert saisi mardi fait croire qu’un agent s’est trompé lundi.

Pendant que la campagne est lancée, les mouvements réels continuent d’exister (un ordinateur part en réparation). Ils sont enregistrés dans le référentiel vivant et marqués « mouvement pendant campagne », pour que l’écart soit expliqué au lieu d’être traité comme une perte.

**4. Découper en missions**

Une mission est l’unité de travail d’un agent ou d’un binôme.

- Une mission porte sur une zone : un bâtiment, un niveau, une aile, un groupe de locaux, ou un local technique.
- Elle contient la liste des biens attendus dans cette zone, issue de la photo.
- Elle a un responsable, éventuellement des co-équipiers, une date au plus tôt et une date au plus tard.
- Une zone du périmètre appartient à une seule mission ouverte à la fois. Cette règle évite que deux agents comptent le même bureau et produisent deux vérités.

Le logiciel signale les trous (un local du périmètre sans mission) et les chevauchements (un local dans deux missions). La campagne ne peut pas passer « prête à lancer » tant que ces deux listes ne sont pas vides, ou explicitement acceptées par avenant (local reporté, avec motif).

Deux façons de travailler, au choix par mission :

- **Guidée.** L’agent voit la liste des biens attendus et les coche. Adapté aux bureaux et au mobilier.
- **Au fil du scan.** L’agent balaie la zone et scanne ce qu’il voit. Les biens attendus non scannés restent en reste à faire. Adapté aux locaux denses et à l’informatique.

**5. Définir le constat**

Le modèle de constat est fixé avant le lancement et ne change plus ensuite. Champs recommandés pour la première version :

| Champ | Règle |
| --- | --- |
| Bien concerné | Identifié par scan, ou choisi dans la liste, ou créé comme « trouvé non répertorié » |
| Présence | Présent et au bon endroit ; présent ailleurs ; absent ; inaccesssible ; trouvé et non attendu |
| Local constaté | Obligatoire si la présence contredit le local théorique |
| État | Bon ; à surveiller ; dégradé ; hors service |
| Quantité constatée | Pour les biens suivis en lot |
| Photo | Obligatoire sur anomalie, facultative sinon |
| Commentaire | Obligatoire dès que la présence ou l’état s’écarte de l’attendu |
| Motif d’absence d’étiquette | Étiquette manquante, illisible, ou bien jamais étiqueté |

Ajouter trop de champs ralentit le terrain et dégrade la qualité. Mieux vaut un constat court, systématique, qu’une fiche longue remplie une fois sur trois.

**6. Préparer les équipes et le terrain**

- Affecter les agents et les superviseurs, avec un droit limité aux sites de la campagne.
- Vérifier que chaque agent a un compte et un appareil, et qu’il a pu télécharger une mission d’essai.
- Produire les étiquettes manquantes des biens du périmètre qui doivent être étiquetés avant le jour J. Un bien sans étiquette reste inventoriable, avec un motif.
- Rédiger la consigne de campagne, visible dans le mobile : ce qui se compte, ce qui s’ignore (affaires personnelles, consommables, matériel d’un prestataire, biens en leasing clairement identifiés).
- Prévenir les responsables de site : dates, besoin d’accès, demande de ne pas lancer un déménagement de mobilier pendant la fenêtre.

**7. Faire un essai sur une zone pilote**

Pour la première campagne de l’entreprise, une zone réelle est jouée de bout en bout : gel, mission, scan, écart volontaire, synchro, qualification. L’essai sert à ajuster la consigne et la durée estimée par local. Les constats d’essai sont ensuite annulés, avec trace, et ne rentrent pas dans le PV.

### 5.4 Lancement

Le lancement est un acte explicite, daté, attribué au chef de campagne. Il n’est pas l’enregistrement de la date de début.

**Checklist de feu vert.** Tant qu’une ligne bloquante est rouge, le bouton Lancer reste inactif.

| Contrôle | Bloquant |
| --- | --- |
| Objectif, sponsor, dates renseignés | Oui |
| Périmètre non vide | Oui |
| Photo du référentiel générée et datée | Oui |
| Chaque local du périmètre est dans une mission, ou reporté avec motif | Oui |
| Aucun local dans deux missions ouvertes | Oui |
| Chaque mission a un responsable | Oui |
| Modèle de constat figé | Oui |
| Consigne publiée | Oui |
| Taux d’étiquetage du périmètre au-dessus du seuil fixé, ou dérogation écrite | Oui, si la politique l’exige |
| Essai pilote accepté | Oui pour la toute première campagne de l’entreprise, non ensuite |
| Responsables de site informés | Non bloquant, mais affiché |

**Ce que le lancement déclenche**

- La photo du référentiel devient la référence officielle de comparaison.
- Les missions passent à « à faire » et apparaissent sur le mobile des agents concernés.
- Les agents peuvent télécharger leur lot pour travailler hors connexion.
- Les responsables de site et les superviseurs reçoivent une notification : campagne ouverte, leurs zones, la date de fin.
- L’horloge de la campagne démarre : les retards se calculent à partir de ce moment-là.

**Lancement partiel.** Un groupe multi-sites lance rarement tout le même matin. Le logiciel permet de lancer la campagne site par site, dans le même dossier de campagne. Chaque site a sa date de lancement et sa date de fin. Le PV final consolide les sites. Un site non lancé reste visible comme tel, pour qu’on ne le croie pas « déjà inventorié ».

**Annulation avant constat.** Si aucun constat n’a été saisi, le lancement peut être annulé : retour en préparation, photo conservée ou régénérée, motif obligatoire.

### 5.5 Exécution terrain

L’agent ouvre une mission. Il voit le nombre de biens attendus, le nombre déjà constatés, et les locaux de la zone.

Parcours nominal :

1. Il entre dans un local, ou scanne l’étiquette du local si les locaux sont eux-mêmes étiquetés.
2. Il scanne un bien.
3. Si le bien est attendu dans cette mission, le mobile propose un constat court : présent, état, photo si besoin, validation.
4. Il passe au bien suivant.
5. En fin de local, il voit les biens attendus encore non vus dans ce local.
6. En fin de mission, il traite le reste : absent, inaccessible, ou « je n’ai pas pu terminer ».
7. Il signe la fin de mission. Sa signature signifie « j’ai terminé ma zone », pas « tout est conforme ».

Cas que le mobile doit traiter sans appeler le superviseur à chaque fois :

| Situation | Comportement |
| --- | --- |
| Bien attendu, au bon endroit | Constat rapide |
| Bien attendu, trouvé dans un autre local de la même mission | Local constaté différent, écart « déplacement interne » |
| Bien attendu dans une autre mission ou un autre site | Constat « trouvé hors zone ». Aucun transfert automatique. Le superviseur décide |
| Code inconnu ou étiquette inconnue | Fiche provisoire « trouvé non répertorié » : photo, local, description, famille supposée |
| Étiquette illisible | Saisie du code à la main, motif obligatoire |
| Local fermé, en travaux, dangereux | Local marqué inaccessible, motif, demande de replanification. Les biens du local ne deviennent pas des manquants |
| Même bien constaté deux fois | Le second constat est refusé, ou proposé comme correction du premier si c’est le même agent |

Le superviseur, sur le web ou sur une vue mobile plus large :

- voit l’avancement de ses missions ;
- réaffecte une mission non commencée ;
- renvoie une mission signée si le constat est incomplet, avec un motif ;
- qualifie les écarts de son secteur ;
- ajoute un local oublié par avenant, si le chef de campagne l’y autorise.

**Hors connexion.** Sous-sols, locaux techniques et sites distants imposent le mode hors ligne. L’agent télécharge la mission avant d’entrer. Les constats s’empilent sur l’appareil. À la reconnexion, ils remontent. Si deux appareils ont constaté le même bien, le serveur garde les deux propositions et les marque en conflit : un superviseur choisit, rien n’est écrasé en silence.

### 5.6 Pilotage pendant la campagne

Le chef de campagne dispose d’une vue unique :

- biens constatés / biens attendus, en nombre et en valeur ;
- avancement par site, bâtiment, mission, agent ;
- missions non démarrées alors que leur date de début est passée ;
- agents sans synchronisation depuis un délai paramétré ;
- locaux inaccessibles en attente de replanification ;
- écarts ouverts par type ;
- conflits de synchronisation non tranchés.

Actions de pilotage :

- relancer un agent ou un responsable de site ;
- prolonger une date de fin, avec motif, sans rouvrir le périmètre ;
- suspendre une zone ;
- retirer une mission non commencée et la réaffecter ;
- refuser une demande d’élargissement du périmètre qui arriverait « parce qu’on est sur place ». L’élargissement est un avenant : qui le demande, quel local, quels biens, quelle photo complémentaire.

### 5.7 Écarts et décisions

Un écart est un constat qui ne reproduit pas la photo du référentiel. Le constater et le décider sont deux étapes séparées. L’agent constate. Il ne sort pas un bien des comptes et ne le transfère pas définitivement.

Types d’écarts :

| Type | Lecture |
| --- | --- |
| Manquant | Attendu dans la zone, non vu, local visitable |
| Inaccessible | Zone non visitable : ce n’est pas encore un manquant |
| Déplacé | Vu dans un autre local ou un autre site |
| Excédent | Vu, absent de la photo |
| État | Présent, état inférieur au seuil accepté |
| Identification | Doublon, deux étiquettes, numéro de série en contradiction |
| Entité | Bien d’une autre société du groupe, ou d’un prestataire, trouvé sur le site |
| Quantité | Écart de quantité sur un bien suivi en lot |

Circuit de décision :

```text
Constat de l'agent
   → qualification du superviseur (confirme, corrige, ou renvoie)
      → décision du responsable patrimoine
         → si la décision change l'existence ou la valeur comptable :
            file d'attente finance
         → sinon :
            mise à jour du référentiel après clôture
```

Décisions possibles, selon le type :

- mettre à jour le local et le détenteur ;
- créer le bien trouvé, à partir de la fiche provisoire, après qualification ;
- lancer une recherche, avec une date de revue, sans solder l’écart ;
- proposer une sortie d’actif (perte, mise au rebut, cession déjà faite et non enregistrée) ;
- rattacher l’excédent à un bien déjà connu (doublon) ;
- classer sans suite, avec motif (bien personnel, bien d’un prestataire, consommable).

Seuils à paramétrer : au-delà d’une valeur, d’une famille sensible (informatique, sécurité) ou d’un nombre de manquants, la décision remonte au sponsor de la campagne et à la finance. En dessous, le responsable patrimoine décide dans le cadre de la politique.

Chaque décision garde : auteur, date, motif, pièce jointe éventuelle, et lien vers le constat d’origine.

### 5.8 Clôture

La clôture commence lorsque le chef de campagne arrête les constats. Conditions pour entrer en clôture :

- chaque mission est signée, ou annulée avec motif ;
- chaque local inaccessible est soit replanifié et constaté, soit accepté comme non couvert, avec un responsable nommé ;
- les conflits de synchronisation sont tranchés.

Conditions pour signer et passer à « close » :

- chaque écart est qualifié (la décision peut être « en recherche », à condition qu’un responsable et une date de revue soient posés) ;
- le taux de couverture est calculé et figé : biens constatés présents, manquants, inaccessibles, excédents, rapportés aux biens attendus ;
- le projet de procès-verbal est relu par le sponsor.

Le procès-verbal contient : objectif, périmètre, période, méthode, équipes, taux de couverture, synthèse des écarts en nombre et en valeur, décisions prises, écarts laissés ouverts, réserves (locaux non visités). Signatures : chef de campagne, sponsor patrimoine, et finance lorsque des sorties d’actif sont proposées.

Après signature :

- les constats sont verrouillés ;
- les décisions acceptées s’appliquent au référentiel vivant (localisations, créations, propositions de sortie) ;
- la photo et le PV restent consultables ;
- la campagne suivante pourra se comparer à celle-ci.

Une campagne close ne se corrige pas. Une erreur découverte ensuite fait l’objet d’un mouvement daté dans le référentiel, ou d’une campagne de contrôle, avec référence au PV.

---

## 6. Le référentiel, en dehors des campagnes

La campagne révèle l’état du parc. Le référentiel le tient à jour entre deux campagnes. Sans ce travail continu, la campagne suivante repart de données déjà fausses.

### 6.1 Lieux

- **Site** : nom, code, adresse, société, responsable de site, consignes d’accès, fuseau et calendrier d’ouverture.
- **Bâtiment** : site, code, nom, usage principal, nombre de niveaux, année, statut (en service, travaux, vacant, cédé).
- **Niveau** : bâtiment, indice, nom usuel.
- **Local** : code unique, nom, type (bureau, open space, salle de réunion, accueil, archive, sanitaire, local technique, parking, stockage, circulation), surface, capacité d’accueil, statut (occupé, vacant, travaux, condamné).
- **Zone d’inventaire** : regroupement de locaux réutilisable d’une campagne à l’autre (aile A du R+2, par exemple).

Un bien est localisé dans un local, pas seulement « dans le bâtiment ». Un bien dont on ignore le local est accepté, et il apparaît dans une liste de données à fiabiliser : il entrera difficilement dans une mission guidée.

### 6.2 Biens

Fiche minimale :

- identifiant interne stable, jamais réutilisé ;
- code visible sur l’étiquette ;
- désignation ;
- nature : bien immobilier, ou bien rattaché ;
- famille et sous-famille ;
- société propriétaire (l’entité juridique, qui peut différer du site d’utilisation) ;
- statut ;
- local actuel et détenteur actuel ;
- marque, modèle, numéro de série lorsque le bien est unitaire ;
- quantité et unité lorsque le bien est suivi en lot ;
- date d’entrée dans le parc, fournisseur, valeur d’acquisition si la finance autorise cette donnée dans cet outil ;
- état connu et date du dernier constat ;
- photos et pièces.

Statuts proposés :

```text
En commande → reçu → en service → (en prêt | en réparation | en stock)
   → proposé à la sortie → sorti
```

Un bien sorti reste lisible. Il disparaît des campagnes futures et reste dans les campagnes passées.

Familles de départ, à ajuster avec le métier :

- immobilier : terrain, bâtiment, lot de copropriété ;
- mobilier : bureau, siège, rangement, salle de réunion ;
- informatique : poste, écran, imprimante, réseau, téléphone ;
- technique : CVC, énergie, ascenseur, groupe électrogène ;
- sécurité : contrôle d’accès, vidéo, incendie ;
- autre équipement affecté au site.

### 6.3 Mouvements

Tout changement de local, de détenteur, de statut ou de société est un mouvement : date, auteur, origine, destination, motif. La fiche bien montre la situation actuelle. L’historique montre le chemin.

Mouvements utiles dès la première version : affectation initiale, transfert de local, changement de détenteur, mise en réparation, retour, mise en stock, proposition de sortie, sortie.

Les mouvements pendant une campagne lancée sur ce bien sont marqués, comme indiqué au chapitre 5.3.

### 6.4 Étiquettes

- Un bien unitaire a un code unique, porté par un QR ou un code-barres.
- Le code pointe vers l’identifiant. Il ne contient pas la fiche complète : la fiche change, l’étiquette non.
- Génération en planche, réimpression, invalidation d’une étiquette perdue ou doublonnée.
- Un bien peut avoir zéro étiquette active. La campagne le tolère avec un motif. Le tableau de bord suit le taux d’étiquetage, parce qu’il conditionne la vitesse du terrain.

Les locaux peuvent recevoir une étiquette de local. Ce n’est pas indispensable pour la première campagne. Cela accélère beaucoup le rattachement « je suis dans ce bureau ».

### 6.5 Occupation

Entre deux inventaires de biens, l’entreprise a aussi besoin de savoir qui occupe les mètres carrés.

- Un local est affecté à un service et à un centre de coût, sur une période.
- Un local vacant reste un local, avec une date de vacance.
- Le taux d’occupation d’un bâtiment se calcule à partir des locaux occupés et de leur capacité, pas à partir d’une saisie manuelle séparée.

Ce domaine peut attendre la deuxième étape du projet. Il faut seulement décider dès maintenant qu’un local a un type, une surface et un statut, pour ne pas repeindre le référentiel plus tard.

### 6.6 Documents et échéances

À attacher au site, au bâtiment, au local, au bien ou à la campagne :

- plans d’étage ;
- photos ;
- diagnostics et contrôles réglementaires, avec une date de validité ;
- baux et avenants ;
- procès-verbaux d’inventaire.

Une date de validité permet ensuite un échéancier : contrôles à renouveler, baux qui arrivent à préavis. C’est une fonctionnalité de logiciel complet, à placer après le cycle d’inventaire.

### 6.7 Baux et contrats

À prévoir dans le modèle, à construire ensuite :

- type (bail, mise à disposition interne, convention d’occupation) ;
- bailleur, preneur, site ou bâtiment concerné ;
- dates, préavis, loyer, indexation ;
- pièces jointes.

Le lien utile avec l’inventaire : un bien trouvé sur site peut appartenir au bailleur ou à un prestataire. La consigne de campagne et le type d’écart « entité » servent à ne pas les enregistrer comme biens de l’entreprise.

---

## 7. Indicateurs

Peu d’indicateurs, lus souvent, valent mieux qu’une page de graphiques.

**Pendant une campagne**

- Couverture : biens constatés / biens attendus.
- Reste à faire par site et par mission.
- Missions en retard.
- Locaux inaccessibles.
- Écarts ouverts, par type.
- Part de constats saisis hors connexion encore non synchronisés.

**Entre les campagnes**

- Fraîcheur : part des biens en service dont le dernier constat a plus de N mois. N est la politique d’inventaire (12 mois pour une annuelle, autre valeur pour une tournante).
- Biens sans local, sans détenteur, sans étiquette.
- Manquants encore « en recherche ».
- Valeur des sorties proposées non encore traitées par la finance.
- Taux d’occupation par site et par bâtiment.
- Échéances documentaires à 90 jours.

Chaque indicateur est filtrable par société et par site, parce qu’un directeur de filiale ne pilote pas le groupe, et la direction groupe ne s’arrête pas au détail d’un étage.

---

## 8. Exigences propres à une grande entreprise

Ces points ne sont pas des options d’ergonomie. Ils conditionnent l’acceptation du logiciel.

- **Multi-sociétés.** Un groupe, plusieurs entités juridiques. Un bien a une société propriétaire et un lieu d’utilisation. Les droits d’un utilisateur s’arrêtent aux sociétés et aux sites qui lui sont confiés.
- **SSO et comptes nominatifs.** Chaque constat est imputable à une personne. Les comptes partagés « inventaire-site » rendent le PV inutilisable en cas de contestation.
- **Journal d’audit.** Qui a gelé le périmètre, qui a lancé, qui a modifié un constat, qui a décidé un écart, qui a signé. Le journal n’est pas effaçable par les utilisateurs métier.
- **Séparation des devoirs.** L’agent qui constate ne signe pas le PV. La personne qui propose une sortie d’actif n’est pas la seule à la valider lorsque le seuil finance est atteint.
- **Hors connexion et conflits.** Déjà décrits. À traiter comme un parcours normal, pas comme un cas d’erreur.
- **Volumétrie à clarifier tôt.** Ordres de grandeur à demander : nombre de sociétés, de sites, de locaux, de biens, d’agents simultanés, taille des photos. Ces chiffres changent l’import initial et la façon de découper les missions, pas le découpage fonctionnel.
- **Conservation.** Campagnes, photos et PV se conservent selon la durée demandée par l’audit interne (souvent plusieurs exercices). Un bien sorti reste retrouvable.
- **Langue et accessibilité.** Interface en français. Libellés métier stables, définis dans le glossaire de ce document, repris tels quels dans les écrans.
- **Import du premier référentiel.** La première mise en service lit un fichier (export de l’existant, tableur du patrimoine). L’import produit un rapport : lignes acceptées, lignes rejetées, doublons, biens sans local. On ne « nettoie en silence ».
- **Passerelle comptable, plus tard.** Le logiciel patrimoine peut proposer une création, un transfert ou une sortie. L’écriture comptable reste dans l’outil finance. Assets Pro transmet une décision qualifiée. Il ne devient pas un second logiciel d’immobilisations.

---

## 9. Règles métier à figer avant de construire

Ces règles coûtent cher à changer une fois les campagnes réelles passées. Elles tiennent en une page que la direction peut signer.

1. Un bien a un identifiant stable, une société propriétaire et, lorsqu’il est en service, un local.
2. La comparaison d’une campagne se fait contre la photo prise au gel, pas contre le référentiel au jour du constat.
3. Une zone ouverte n’est confiée qu’à une mission à la fois.
4. Un local inaccessible n’alimente pas le taux de manquants. Il alimente le taux de non-couverture.
5. L’agent constate. Le superviseur qualifie. Le patrimoine décide. La finance valide si la décision touche l’existence ou la valeur comptable, au-delà du seuil.
6. Une campagne close est immuable.
7. Un mouvement sur un bien couvert par une campagne lancée est tracé comme mouvement pendant campagne.
8. Une étiquette porte un code, pas le contenu de la fiche.
9. Tout accès est limité à un périmètre. Toute action sensible est journalisée.
10. La consigne de campagne dit explicitement ce qui est hors périmètre : affaires personnelles, consommables, biens de prestataires, biens du bailleur.

---

## 10. Organisation du travail : dans quel ordre construire

Chaque lot est livrable et montrable. On ne démarre pas le lot suivant tant que le précédent a été essayé sur des données réalistes, même réduites à un site.

| Lot | Contenu | Preuve que c’est terminé |
| --- | --- | --- |
| 1. Socle | Connexion, rôles, sociétés, sites, bâtiments, niveaux, locaux | Un responsable de site retrouve ses locaux et ne voit pas le site voisin |
| 2. Biens | Fiches, familles, statuts, mouvements, import du fichier existant, liste des données à fiabiliser | Un patrimoine importe un extrait réel et corrige les lignes en erreur |
| 3. Campagne pilote | Préparation, checklist, lancement, missions web, constats mobiles en ligne, signature de mission, clôture simple | Une campagne sur un bâtiment réel passe de la préparation au PV, sans écart complexe |
| 4. Écarts | Types d’écarts, circuit de décision, seuils, application des décisions au référentiel | Un manquant, un déplacement et un excédent suivent chacun leur circuit jusqu’à la décision |
| 5. Terrain réel | Hors connexion, conflits, étiquettes, lancement site par site, relances | Une mission en sous-sol se synchronise après coup, sans doublon silencieux |
| 6. Pilotage | Indicateurs de fraîcheur, rapports, comparaison avec la campagne précédente | La direction lit la couverture et les écarts ouverts sans exporter un tableur |
| 7. Complétude | Occupation, documents à échéance, baux, file d’attente finance | Un bail et un contrôle réglementaire ont une date, et une sortie d’actif attend la finance |

Le lot 3 est le premier moment où la demande du directeur est visible : préparer et lancer une campagne. Les lots 1 et 2 existent pour que ce lancement porte sur des biens réels.

Découpage d’une semaine de campagne pilote, utile pour calibrer le lot 3 :

| Jour | Qui | Quoi |
| --- | --- | --- |
| J-10 | Chef de campagne | Périmètre, photo, trous de données |
| J-7 | Patrimoine + site | Étiquettes manquantes, consignes d’accès, information aux occupants |
| J-5 | Chef de campagne | Missions, affectations, essai sur un local |
| J-1 | Agents | Téléchargement des missions, vérification des comptes |
| J | Chef de campagne | Lancement le matin. Constats dans la journée. Point d’avancement en fin de journée |
| J+1 | Superviseurs | Qualification des écarts |
| J+3 | Sponsor | Relecture du PV et signature si le périmètre pilote est petit |

---

## 11. Répartition des responsabilités sur une campagne

A = décide, R = réalise, C = est consulté, I = est informé.

| Activité | Direction patrimoine | Chef de campagne | Superviseur | Agent | Resp. de site | Finance |
| --- | --- | --- | --- | --- | --- | --- |
| Fixer l’objectif et le sponsor | A | R | I | I | I | C |
| Définir le périmètre et geler la photo | C | A/R | C | I | C | C |
| Découper et affecter les missions | I | A | R | I | C | I |
| Donner le feu vert et lancer | A | R | I | I | I | I |
| Constater sur le terrain | I | I | C | R | C | I |
| Traiter un local inaccessible | I | A | R | C | R | I |
| Qualifier un écart | C | A | R | C | C | I |
| Décider un transfert ou une création | A | R | C | I | I | I |
| Proposer une sortie d’actif | A | R | I | I | I | C |
| Valider une sortie au-delà du seuil | C | I | I | I | I | A/R |
| Signer le PV | A | R | C | I | C | C si sorties |

---

## 12. Parcours concret

Pour rendre le fonctionnement tangible : une entreprise de douze sites lance l’inventaire annuel du mobilier et de l’informatique sur deux sites pilotes, avant de généraliser.

1. Le responsable patrimoine crée la campagne « Inventaire annuel — sites Lyon et Nantes », type annuelle, sponsor directeur du patrimoine, fenêtre de trois semaines.
2. Il inclut les deux sites, familles mobilier et informatique, statuts en service et en prêt. Il exclut les locaux techniques et les biens déjà sortis. L’écran affiche 1 840 biens attendus, dont 220 sans étiquette et 35 sans local.
3. Les 35 biens sans local sont qualifiés avant gel, ou explicitement laissés dans une mission « à localiser » rattachée au responsable de site. Les étiquettes manquantes partent en impression pour les biens unitaires.
4. Il valide la photo. Le référentiel de comparaison est figé ce jour-là.
5. Il crée une mission par niveau, en mode guidé pour les bureaux et en mode scan pour les salles informatiques. Deux niveaux se chevauchent : le logiciel bloque le passage à « prête à lancer » tant que le local en double n’est retiré de l’une des missions.
6. Les agents téléchargent un essai. La consigne précise : ne pas compter les écrans d’un prestataire présents en salle projet, noter les portables en prêt s’ils sont physiquement là.
7. Le lundi, site de Lyon seulement : le chef de campagne lance. Nantes reste « non lancé » dans le même dossier. Les agents lyonnais voient leurs missions. Le responsable de site a reçu les dates.
8. Un agent en sous-sol perd le réseau. Il continue. Le soir, 40 constats remontent. L’un d’eux porte sur un écran déjà constaté le matin par un collègue : conflit, le superviseur garde le constat le plus complet et écarte l’autre avec motif.
9. Un siège de bureau est trouvé au mauvais étage : écart « déplacé ». Un ordinateur absent d’un bureau fermé à clé n’est pas un manquant : le local est inaccessible et replanifié le lendemain avec le responsable de site. Trois écrans sans fiche sont créés en « trouvé non répertorié ».
10. Le chef de campagne voit jeudi que deux missions n’ont pas démarré. Il réaffecte.
11. Nantes est lancé la semaine suivante, même campagne, même photo de principe complétée par une photo propre à ce site au moment de son lancement.
12. En clôture, 96 % des biens attendus ont un constat, 1,2 % sont manquants, 2 % étaient inaccessibles puis revus, le reste est déplacé ou en excédent. Trois manquants dépassent le seuil : ils partent en file finance. Les autres déplacements sont acceptés par le patrimoine.
13. Le PV est signé. Les locaux sont mis à jour. La campagne est close. Six mois plus tard, l’indicateur de fraîcheur montre que les dix autres sites n’ont jamais été vus : c’est le sujet de la campagne suivante, pas une réouverture de celle-ci.

---

## 13. Décisions à prendre avec le directeur

Le cadrage peut avancer sans ces réponses. Le lot 3 (la première vraie campagne) ne devrait pas démarrer tant qu’elles ne sont pas tranchées.

| # | Question | Pourquoi elle change le produit |
| --- | --- | --- |
| 1 | Inventorie-t-on les immeubles, les biens qui sont dedans, ou les deux dès la première mise en service ? | Détermine les fiches et le périmètre de la campagne pilote |
| 2 | L’inventaire engage-t-il la comptabilité, ou sert-il d’abord l’exploitation et le contrôle interne ? | Détermine si la finance est dans le circuit dès le lot 4 |
| 3 | Où est la liste aujourd’hui : tableur, outil comptable, les deux, aucune ? | Détermine l’import et le volume de fiabilisation |
| 4 | Faut-il une étiquette sur chaque bien unitaire avant de lancer ? | Détermine s’il existe un chantier d’étiquetage avant le lot 3 |
| 5 | Politique visée : annuelle, tournante, ou campagnes uniquement à la demande ? | Détermine l’indicateur de fraîcheur et le découpage |
| 6 | À partir de quelle valeur ou de quelle famille une sortie d’actif doit-elle être validée par la finance ? | Règle 5 du chapitre 9 |
| 7 | Combien de sociétés, de sites, de locaux, de biens, d’agents en même temps ? | Dimensionne l’import, les missions et le hors ligne |
| 8 | Les agents sont-ils salariés, un prestataire, ou les deux ? | Comptes nominatifs, durée de conservation, périmètres |
| 9 | Quels lieux sont sans réseau fiable ? | Priorité du lot 5 |
| 10 | Première campagne réelle : quel site, quelle famille, quelle date ? | Cible du lot 3. Tout le reste s’aligne dessus |

---

## 14. Glossaire

| Terme | Sens dans Assets Pro |
| --- | --- |
| Patrimoine immobilier | Sites, bâtiments, niveaux, locaux, et les biens immobiliers eux-mêmes |
| Bien rattaché | Bien unitaire ou lot situé dans un local et suivi par l’inventaire |
| Référentiel | État courant des lieux et des biens, mis à jour par les mouvements et par les décisions de campagne |
| Photo | Copie figée du référentiel pour une campagne, utilisée comme point de comparaison |
| Périmètre | Lieux et biens couverts par une campagne |
| Mission | Travail confié à un agent sur une zone, avec une liste de biens attendus |
| Constat | Ce que l’agent a vu pour un bien, à un instant, dans une mission |
| Écart | Constat qui diffère de la photo |
| Couverture | Part des biens attendus pour lesquels un constat exploitable existe |
| Manquant | Bien attendu, local visitable, bien non vu |
| Excédent | Bien vu, absent de la photo |
| Procès-verbal | Document signé qui fige le résultat d’une campagne close |
| Détenteur | Personne ou service qui répond du bien au quotidien |
| Société propriétaire | Entité juridique qui porte le bien |

---

## 15. Ce que ce document ne fait pas

Il ne choisit pas les technologies, le format des étiquettes, ni les écrans pixel par pixel. Il ne remplace pas un chiffrage. Il donne le langage commun et l’ordre de construction.

Prochaine étape utile, une fois les dix questions du chapitre 13 parcourues avec le directeur : figer la réponse sur une page, choisir le site pilote, et seulement ensuite décrire les écrans du lot 1.
