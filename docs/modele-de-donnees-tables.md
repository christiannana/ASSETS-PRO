# Assets Pro — Tables de la base de données

Modèle relationnel déduit du cadrage et du catalogue fonctionnel.

73 tables. Elles portent les données du patrimoine, des campagnes et des décisions. Les cycles fermés (statuts, types d’écart, présences) sont des codes contrôlés, listés en annexe : les faire vivre dans une table chacun multiplierait le schéma sans donner de prise au métier.

Documents liés :

- `docs/cadrage-fonctionnel-patrimoine-et-inventaire.md`
- `docs/catalogue-fonctionnalites.md`
- `docs/schema-graphique.md`

Le moteur n’est pas choisi. Les conventions ci-dessous sont celles d’une base relationnelle (PostgreSQL convient). Aucune table n’est créée dans le projet à ce stade.

---

## Conventions

- Clé primaire `id` sur chaque table (identifiant technique, non réutilisé).
- Les codes métier stables (`societe.code`, `bien.identifiant`, `etiquette.code`, `local.code`) sont uniques et distincts de `id`.
- Colonnes communes, non répétées dans les fiches : `cree_le`, `cree_par`, `modifie_le`, `modifie_par`.
- On n’efface pas une ligne qui a servi de preuve (constat, photo, mouvement, campagne close). On passe par un statut (`archive`, `sorti`, `invalide`) ou par une date de fin.
- Les droits par société, site et campagne se lisent dans `habilitation`. Toute requête métier les applique.
- `ligne_photo` recopie les attributs du bien au moment du gel. Le référentiel vivant (`bien`, `mouvement`) continue d’évoluer sans réécrire la photo.
- Un lien noté `porteur_type` + `porteur_id` désigne un objet de nature variable (document, commentaire). Le couple est contrôlé par l’application.

---

## 1. Gouvernance et accès

### societe

Entité juridique du groupe. Propriétaire de biens, cadre des droits et des procès-verbaux.

| Colonne | Rôle |
| --- | --- |
| code | Code stable, unique |
| raison_sociale | Nom |
| statut | active, inactive |

### utilisateur

Compte nominatif. Auteur des constats, des lancements et des signatures.

| Colonne | Rôle |
| --- | --- |
| identifiant_externe | Identifiant de l’annuaire d’entreprise |
| nom, prenom, email | Identité et canal de relance |
| societe_id | Société d’appartenance |
| statut | actif, inactif |
| inactif_le | Date de désactivation |

### role

Rôle métier : direction du patrimoine, chef de campagne, superviseur, agent, responsable de site, détenteur, finance, administrateur, auditeur.

| Colonne | Rôle |
| --- | --- |
| code | Code stable |
| libelle | Libellé affiché |

### habilitation

Droit d’un utilisateur à exercer un rôle sur un périmètre. Société, site et campagne vides signifient « tout le périmètre autorisé par les lignes renseignées au-dessus ». Une ligne d’agent pointe en pratique vers une campagne ou un site.

| Colonne | Rôle |
| --- | --- |
| utilisateur_id | Titulaire |
| role_id | Rôle |
| societe_id | Périmètre société, facultatif |
| site_id | Périmètre site, facultatif |
| campagne_id | Périmètre campagne, facultatif |
| debut, fin | Validité |

### delegation

Remplacement temporaire. Le délégataire reçoit une habilitation datée. Le journal garde les deux noms.

| Colonne | Rôle |
| --- | --- |
| titulaire_id | Utilisateur remplacé |
| delegataire_id | Utilisateur qui agit |
| habilitation_id | Droit délégué |
| debut, fin | Fenêtre |
| motif | Motif |

### appareil

Téléphone ou tablette autorisé à emporter une mission hors connexion.

| Colonne | Rôle |
| --- | --- |
| utilisateur_id | Compte lié |
| identifiant_appareil | Identifiant de l’appareil |
| enregistre_le | Première vue |
| derniere_synchro_le | Dernier échange réussi |
| revoque_le | Révocation, vide si l’appareil est autorisé |

### journal_audit

Piste des actes sensibles et historique des fiches (lieux, biens, droits). Consultable, non modifiable par les métiers.

| Colonne | Rôle |
| --- | --- |
| utilisateur_id | Auteur, vide si acte technique |
| action | Code d’action |
| porteur_type, porteur_id | Objet visé |
| ancienne_valeur, nouvelle_valeur | Contenu avant / après |
| date_action | Horodatage |

### notification

Message adressé à un utilisateur, rattaché à l’objet qui le justifie.

| Colonne | Rôle |
| --- | --- |
| utilisateur_id | Destinataire |
| type_notification | mission_assignee, campagne_lancee, ecart_a_qualifier, pv_a_signer, … |
| porteur_type, porteur_id | Objet cible |
| titre | Texte court |
| lu_le | Lecture, vide si non lu |

### parametre_politique

Règles signées par la direction : fraîcheur en mois, seuil finance, familles sensibles, taux d’étiquetage minimal, délai d’échéance, durée de conservation. Une campagne lancée n’en hérite pas en direct : elle en prend une copie dans `campagne_regle`.

| Colonne | Rôle |
| --- | --- |
| cle | Identifiant de la règle |
| valeur | Valeur en vigueur |
| date_effet | Début d’application |
| motif | Motif du changement |

---

## 2. Lieux

Hiérarchie : `societe` → `site` → `batiment` → `niveau` → `local`.

### site

Lieu géographique d’exploitation. Unité habituelle d’un lancement partiel.

| Colonne | Rôle |
| --- | --- |
| code, nom | Identité |
| adresse | Adresse postale |
| responsable_id | Utilisateur responsable de site |
| consignes_acces | Horaires, conditions d’entrée |
| statut | en_service, travaux, cede, archive |

### site_societe

Sociétés liées à un site, avec un rôle. Permet qu’une filiale possède et qu’une autre occupe.

| Colonne | Rôle |
| --- | --- |
| site_id, societe_id | Lien |
| role_site | proprietaire, occupante, gestionnaire |

Clé unique : site + société + rôle.

### batiment

Contenant physique. Peut être relié à un bien immobilier (`bien.batiment_id`).

| Colonne | Rôle |
| --- | --- |
| site_id | Site |
| code, nom | Identité |
| usage_principal | Texte court |
| annee_construction | Année, facultative |
| statut | Même famille de statuts que le site |

### niveau

Étage ou niveau d’un bâtiment.

| Colonne | Rôle |
| --- | --- |
| batiment_id | Bâtiment |
| indice | Ordre (sous-sol, RDC, R+1) |
| nom | Nom usuel |

### type_local

Nomenclature paramétrable : bureau, open space, salle de réunion, archive, sanitaire, local technique, parking, stockage, circulation, accueil.

| Colonne | Rôle |
| --- | --- |
| code, libelle | Identité |
| inventoriable | Entré par défaut dans un périmètre de campagne |
| occupable | Entré dans le taux d’occupation |
| actif | Désactivable sans réemploi du code |

### local

Unité de localisation d’un bien.

| Colonne | Rôle |
| --- | --- |
| niveau_id | Niveau |
| type_local_id | Type |
| code, nom | Identité. `code` unique dans l’ensemble du parc |
| surface | Surface, selon la règle fixée dans `parametre_politique` |
| capacite | Nombre de postes |
| statut | en_service, travaux, vacant, condamne, archive |

### zone_inventaire

Regroupement réutilisable de locaux pour constituer des missions.

| Colonne | Rôle |
| --- | --- |
| site_id | Site |
| code, nom | Identité |

### zone_inventaire_local

| Colonne | Rôle |
| --- | --- |
| zone_inventaire_id | Zone |
| local_id | Local |

Clé unique : zone + local.

---

## 3. Organisation et occupation

### service

Service affectataire. Détenteur possible d’un bien, occupant possible d’un local.

| Colonne | Rôle |
| --- | --- |
| societe_id | Société |
| code, nom | Identité |
| actif | En service ou non |

### centre_cout

Code transmis par la finance. Assets Pro le stocke et le restitue.

| Colonne | Rôle |
| --- | --- |
| societe_id | Société |
| code, libelle | Identité |
| actif | En service ou non |

### occupation_local

Période d’occupation d’un local par un service. Deux périodes actives ne se chevauchent pas sur le même local, sauf type explicitement partagé.

| Colonne | Rôle |
| --- | --- |
| local_id | Local |
| service_id | Service occupant |
| centre_cout_id | Centre de coût, facultatif |
| type_occupation | exclusive, partagee, mise_a_disposition |
| debut, fin | Période. `fin` vide = occupation en cours |

### demande_espace

Demande d’un service, instruite par le patrimoine.

| Colonne | Rôle |
| --- | --- |
| service_id | Demandeur |
| site_id | Site visé |
| capacite_souhaitee | Capacité demandée |
| motif | Motif |
| statut | recue, en_instruction, acceptee, refusee |
| local_propose_id | Local proposé, facultatif |
| instruit_par | Utilisateur |
| decide_le | Date de décision |

---

## 4. Biens et mouvements

### famille_bien

Famille paramétrable. Porte les règles de suivi.

| Colonne | Rôle |
| --- | --- |
| code, libelle | Identité |
| nature | unitaire, lot, immobilier |
| etiquetable | Une étiquette active est attendue |
| sensible | Remonte au seuil finance quelle que soit la valeur |
| actif | Désactivable sans réemploi du code |

### sous_famille_bien

| Colonne | Rôle |
| --- | --- |
| famille_bien_id | Famille |
| code, libelle | Identité |
| actif | Désactivable |

### bien

Fiche unique pour un bien rattaché unitaire, un lot, ou un bien immobilier. Les colonnes sans objet pour la nature restent vides.

| Colonne | Rôle |
| --- | --- |
| identifiant | Identifiant métier stable, unique, jamais réattribué |
| societe_id | Société propriétaire |
| famille_bien_id, sous_famille_bien_id | Classement |
| nature | unitaire, lot, immobilier |
| designation | Nom |
| statut | en_commande, recu, en_service, en_pret, en_reparation, en_stock, propose_sortie, sorti |
| local_id | Local actuel. Vide si le bien n’est pas localisé |
| batiment_id | Renseigné pour un bien immobilier qui est ce bâtiment |
| service_detenteur_id | Service qui en répond |
| detenteur_utilisateur_id | Personne détentrice, facultative |
| marque, modele, numero_serie | Suivi unitaire |
| quantite, unite | Suivi en lot |
| mode_detention | pleine_propriete, location, mise_a_disposition. Bien immobilier |
| valeur_acquisition | Visible selon le rôle |
| reference_comptable | Identifiant dans l’outil finance |
| date_entree | Entrée dans le parc |
| fournisseur | Texte facultatif |
| etat_connu | Dernier état retenu |
| dernier_constat_le | Alimente la fraîcheur |
| sortie_le, motif_sortie | Renseignés quand le statut passe à sorti |

### mouvement

Changement daté de local, de détenteur, de statut ou de société. Inverse d’un mouvement = nouveau mouvement, pas une suppression.

| Colonne | Rôle |
| --- | --- |
| bien_id | Bien |
| type_mouvement | affectation, transfert_local, changement_detenteur, pret, retour_pret, mise_reparation, retour_reparation, mise_stock, proposition_sortie, sortie, changement_societe, reactivation |
| date_mouvement | Date d’effet |
| auteur_id | Auteur |
| motif | Motif obligatoire |
| local_origine_id, local_destination_id | Locaux |
| service_origine_id, service_destination_id | Détenteurs |
| statut_origine, statut_destination | Statuts |
| societe_origine_id, societe_destination_id | Sociétés |
| campagne_id | Renseigné si le bien est dans une photo de campagne lancée |
| decision_ecart_id | Renseigné si le mouvement vient d’une décision d’inventaire |
| demande_mouvement_id | Renseigné si le mouvement vient d’une demande |

### demande_mouvement

Demande du détenteur ou issue d’un signalement. La fiche bien ne change qu’à l’acceptation, qui crée un `mouvement`.

| Colonne | Rôle |
| --- | --- |
| bien_id | Bien |
| demandeur_id | Utilisateur |
| type_mouvement | Type demandé |
| local_destination_id | Destination, facultative |
| motif | Motif |
| statut | recue, acceptee, refusee |
| instruit_par | Utilisateur |
| decide_le | Date |

### etiquette

Code porté par le QR ou le code-barres. Le code ne contient pas la fiche. Un code invalidé n’est pas réattribué.

| Colonne | Rôle |
| --- | --- |
| code | Unique |
| porteur_type | bien ou local |
| bien_id | Bien, si porteur bien |
| local_id | Local, si porteur local |
| statut | emis, actif, invalide |
| emise_le | Impression ou émission |
| invalide_le, motif_invalidation | Invalidation |
| remplace_etiquette_id | Étiquette précédente |

---

## 5. Campagne : préparation et lancement

### campagne

Dossier de l’opération, de l’objectif jusqu’au procès-verbal.

| Colonne | Rôle |
| --- | --- |
| code, nom | Identité |
| societe_id | Société porteuse du dossier |
| type_campagne | annuelle, tournante, ciblee, reprise, demenagement, controle |
| objectif | Phrase figée dans la consigne et le PV |
| sponsor_id | Utilisateur signataire patrimoine |
| statut | brouillon, preparee, prete, lancee, en_cours, suspendue, en_cloture, close, archivee |
| date_debut, date_fin | Fenêtre |
| lance_par, lance_le | Acte de lancement |
| photo_figee_le | Gel de la photo |
| campagne_origine_id | Campagne contrôlée, pour un type controle |
| est_essai | Essai pilote, exclu du PV |

### campagne_site

Lancement et horloge propres à chaque site d’une même campagne.

| Colonne | Rôle |
| --- | --- |
| campagne_id, site_id | Lien. Unique |
| statut | non_lance, lance, suspendu, cloture |
| date_debut, date_fin | Fenêtre du site |
| lance_le | Lancement de ce site |

### campagne_regle

Copie des paramètres de politique au lancement. Les changements ultérieurs de `parametre_politique` ne réécrivent pas cette copie.

| Colonne | Rôle |
| --- | --- |
| campagne_id | Campagne |
| cle | Même clé que `parametre_politique` |
| valeur | Valeur figée |

### perimetre_local

Locaux inclus ou exclus avant le gel, puis par avenant.

| Colonne | Rôle |
| --- | --- |
| campagne_id, local_id | Lien |
| inclus | Oui ou non |
| motif_exclusion | Obligatoire si exclu |
| avenant_campagne_id | Vide si le local fait partie du périmètre initial |

### perimetre_famille

Familles de biens entrant dans la campagne.

| Colonne | Rôle |
| --- | --- |
| campagne_id, famille_bien_id | Lien. Unique |

### perimetre_statut_bien

Statuts de biens entrant dans la photo (en pratique en_service et en_pret).

| Colonne | Rôle |
| --- | --- |
| campagne_id | Campagne |
| statut_bien | Code de statut |

### ligne_photo

Une ligne par bien attendu. Copie de comparaison. Les constats s’y comparent.

| Colonne | Rôle |
| --- | --- |
| campagne_id | Campagne |
| bien_id | Bien d’origine |
| avenant_campagne_id | Vide si la ligne est dans la photo initiale |
| identifiant_bien, designation | Copie |
| famille_bien_id, societe_id | Copie |
| local_id | Local théorique au gel |
| service_detenteur_id | Détenteur au gel |
| statut_bien, etat, quantite | Copie |
| valeur_acquisition, numero_serie | Copie |
| code_etiquette | Code actif au gel, facultatif |
| nature | unitaire, lot, immobilier |

Index utiles : campagne + local, campagne + bien.

### equipe

Groupe réutilisable sur un site. N’ouvre aucun droit tant qu’il n’est pas posé sur une mission.

| Colonne | Rôle |
| --- | --- |
| site_id | Site |
| nom | Nom |
| superviseur_id | Utilisateur, facultatif |

### equipe_membre

| Colonne | Rôle |
| --- | --- |
| equipe_id, utilisateur_id | Lien. Unique |

### mission

Unité de travail d’un agent sur une zone.

| Colonne | Rôle |
| --- | --- |
| campagne_id | Campagne |
| equipe_id | Équipe d’origine, facultative |
| zone_inventaire_id | Zone d’origine, facultative |
| nom | Nom de la mission |
| mode_comptage | guide, scan |
| statut | a_faire, en_cours, signee, renvoyee, annulee |
| date_debut, date_fin | Fenêtre |
| signe_par, signe_le | Signature de fin |
| motif_annulation | Si annulée |
| nombre_renvois | Compteur de renvois superviseur |

### mission_local

Locaux couverts. Un local n’appartient qu’à une mission non annulée de la même campagne.

| Colonne | Rôle |
| --- | --- |
| mission_id, local_id | Lien |

Contrainte à tenir dans l’application : pas de doublon de `local_id` parmi les missions ouvertes d’une même campagne.

### mission_participant

| Colonne | Rôle |
| --- | --- |
| mission_id, utilisateur_id | Lien |
| fonction_mission | responsable, coequipier, superviseur |

Un seul responsable par mission.

### consigne_campagne

Texte opérationnel versionné. La version en vigueur au lancement est celle citée par les signatures de mission et par le PV.

| Colonne | Rôle |
| --- | --- |
| campagne_id | Campagne |
| site_id | Vide si la consigne vaut pour toute la campagne |
| version | Numéro croissant |
| texte | Contenu |
| en_vigueur | Une seule version en vigueur par campagne et site |

### controle_lancement

Lignes de la checklist de feu vert, figées au moment du lancement pour le PV.

| Colonne | Rôle |
| --- | --- |
| campagne_id | Campagne |
| campagne_site_id | Site, facultatif |
| code_controle | Objectif, photo, missions, chevauchement, etiquetage, essai, … |
| bloquant | La ligne empêche le lancement |
| statut | ok, ko, deroge |
| motif_derogation | Obligatoire si dérogé |
| valide_par, valide_le | Contrôle |

### avenant_campagne

Ajout ou retrait de périmètre après lancement.

| Colonne | Rôle |
| --- | --- |
| campagne_id | Campagne |
| type_avenant | ajout, retrait |
| motif | Motif |
| auteur_id | Auteur |
| date_avenant | Date |

### avenant_element

Locaux ou familles touchés par l’avenant. Les biens ajoutés ont une `ligne_photo` qui pointe vers l’avenant.

| Colonne | Rôle |
| --- | --- |
| avenant_campagne_id | Avenant |
| porteur_type | local ou famille_bien |
| porteur_id | Objet |

### suspension

Pause d’une campagne ou d’un site. Les constats déjà pris restent.

| Colonne | Rôle |
| --- | --- |
| campagne_id | Campagne |
| campagne_site_id | Vide si la pause est globale |
| motif | Motif |
| debut, reprise_prevue, reprise_reelle | Dates |
| auteur_id | Auteur |
| exclure_du_retard | Les jours suspendus sortent du calcul de retard |

### prolongation

Recul d’une date de fin. L’ancienne date reste dans la ligne.

| Colonne | Rôle |
| --- | --- |
| campagne_id | Campagne |
| mission_id | Vide si la prolongation vise le site ou la campagne |
| campagne_site_id | Vide si elle vise une mission ou la campagne entière |
| ancienne_fin, nouvelle_fin | Dates |
| motif | Motif |
| auteur_id | Auteur |

### relance

Rappel tracé envoyé à un agent, un superviseur ou un responsable de site.

| Colonne | Rôle |
| --- | --- |
| campagne_id | Campagne |
| mission_id | Mission, facultative |
| destinataire_id | Utilisateur |
| auteur_id | Auteur |
| message | Contenu |
| envoye_le | Date |

### telechargement_mission

Preuve qu’une mission a été emportée sur un appareil. Sert au hors connexion et à ne pas afficher « non démarrée » alors que l’agent est en zone blanche.

| Colonne | Rôle |
| --- | --- |
| mission_id | Mission |
| appareil_id | Appareil |
| utilisateur_id | Agent |
| telecharge_le | Téléchargement |
| derniere_remontee_le | Dernier envoi de constats |

---

## 6. Constats terrain

### constat

Ce que l’agent a vu. Un constat conforme n’ouvre pas d’écart. Un local inaccessible est un constat sans bien, avec `presence = inaccessible`.

| Colonne | Rôle |
| --- | --- |
| mission_id | Mission |
| agent_id | Auteur |
| ligne_photo_id | Ligne attendue, vide si excédent ou local inaccessible |
| bien_id | Bien reconnu, facultatif |
| bien_provisoire_id | Trouvaille, facultative |
| local_constate_id | Local vu |
| presence | present_conforme, deplace, absent, inaccessible, trouve_hors_zone, trouve_non_repertorie |
| etat | bon, a_surveiller, degrade, hors_service |
| quantite_constatee | Pour un lot |
| commentaire | Obligatoire hors conforme |
| motif_etiquette | absente, illisible, jamais_etiquete, ou vide |
| code_scanne | Code lu ou saisi |
| date_constat | Heure terrain |
| appareil_id | Appareil |
| hors_ligne | Saisi sans réseau |
| synchronise_le | Arrivée serveur |
| annule_le, motif_annulation | Essai annulé ou constat écarté |
| remplace_constat_id | Constat que celui-ci corrige |

### bien_provisoire

Objet vu sur le terrain, absent de la photo. Devient un `bien` seulement par décision.

| Colonne | Rôle |
| --- | --- |
| campagne_id | Campagne |
| mission_id | Mission |
| local_id | Local de découverte |
| agent_id | Auteur |
| description | Texte |
| famille_bien_id | Famille supposée, facultative |
| bien_cree_id | Bien définitif après décision, vide avant |

La photo de la trouvaille est un `document` porté par ce provisoire ou par le constat.

### conflit_synchronisation

Deux constats divergents sur le même bien attendu. Aucun n’est écrasé.

| Colonne | Rôle |
| --- | --- |
| campagne_id | Campagne |
| ligne_photo_id | Bien attendu, facultatif |
| bien_provisoire_id | Ou trouvaille, facultatif |
| statut | ouvert, tranche |
| tranche_par, tranche_le | Arbitrage |
| motif | Motif du choix |

### conflit_constat

| Colonne | Rôle |
| --- | --- |
| conflit_synchronisation_id | Conflit |
| constat_id | Constat en lice |
| retenu | Oui pour le constat gardé |

---

## 7. Écarts et décisions

### ecart

Écart ouvert automatiquement depuis un constat non conforme, ou depuis un bien provisoire.

| Colonne | Rôle |
| --- | --- |
| campagne_id | Campagne |
| constat_id | Constat source |
| ligne_photo_id | Attendu, facultatif |
| bien_id | Bien, facultatif |
| bien_provisoire_id | Trouvaille, facultative |
| type_ecart | manquant, inaccessible, deplace, excedent, etat, identification, entite, quantite |
| statut | ouvert, qualifie, decide, en_recherche, sans_suite, clos |
| qualifie_par, qualifie_le | Qualification superviseur |
| type_qualifie | Type retenu après qualification |

### decision_ecart

Choix du patrimoine. L’application au référentiel attend la clôture, via `application_decision`.

| Colonne | Rôle |
| --- | --- |
| ecart_id | Écart |
| type_decision | maj_localisation, creer_bien, proposer_sortie, rattacher_doublon, classer_sans_suite, mettre_en_recherche |
| motif | Motif obligatoire |
| auteur_id | Décideur |
| date_decision | Date |
| bien_cible_id | Bien retenu pour un doublon ou bien créé |
| responsable_recherche_id | Pour une mise en recherche |
| date_revue | Date de revue |
| escalade_sponsor | Le seuil de campagne l’exige |
| vise_sponsor_par, vise_le | Visa |
| statut | proposee, visee, a_transmettre, acceptee_finance, refusee_finance, appliquee, sans_suite |

### commentaire

Fil de discussion d’un dossier (écart, décision, demande, signalement). Les messages ne s’effacent pas.

| Colonne | Rôle |
| --- | --- |
| porteur_type, porteur_id | Objet commenté |
| auteur_id | Auteur |
| texte | Contenu |
| cree_le | Date |

---

## 8. Clôture

### proces_verbal

Document de clôture. Les chiffres sont ceux des constats et des décisions, pas une saisie parallèle.

| Colonne | Rôle |
| --- | --- |
| campagne_id | Campagne. Une version active |
| version | Numéro |
| statut | projet, refuse, signe |
| synthese | Couverture et réserves figées |
| genere_le | Génération |

Le détail ligne à ligne reste dans `ligne_photo`, `constat`, `ecart`. L’export est un fichier `document` porté par le procès-verbal.

### signature_pv

| Colonne | Rôle |
| --- | --- |
| proces_verbal_id | PV |
| utilisateur_id | Signataire |
| fonction_signature | chef_campagne, sponsor, finance |
| decision | accepte, refuse |
| motif | Obligatoire si refus |
| signe_le | Date |
| ordre | Ordre de signature |

### reserve

Non-couverture ou point laissé ouvert, avec un responsable nommé.

| Colonne | Rôle |
| --- | --- |
| campagne_id | Campagne |
| local_id | Local, facultatif |
| ecart_id | Écart, facultatif |
| texte | Réserve |
| responsable_id | Utilisateur |

### application_decision

Journal du report des décisions dans le référentiel au moment de la signature. Une ligne relie la décision au mouvement ou au bien créé.

| Colonne | Rôle |
| --- | --- |
| decision_ecart_id | Décision |
| mouvement_id | Mouvement créé, facultatif |
| bien_id | Bien créé, facultatif |
| statut | appliquee, en_attente_finance, en_recherche, erreur |
| message | Détail |
| applique_le | Date |

---

## 9. Documents, tiers et baux

### document

Tout fichier : plan, diagnostic, photo de référence, photo de constat, pièce de bail, export de PV.

| Colonne | Rôle |
| --- | --- |
| type_document | plan, diagnostic, photo_reference, photo_constat, piece_contrat, export_pv, autre |
| porteur_type, porteur_id | Société, site, bâtiment, niveau, local, bien, campagne, constat, écart, bien provisoire, bail, procès-verbal |
| nom_fichier | Nom d’origine |
| chemin_stockage | Emplacement |
| empreinte | Contrôle d’intégrité |
| taille_octets | Taille |
| date_document | Date du document |
| date_validite | Échéance, facultative |
| auteur_id | Déposant |

### tiers

Bailleur externe ou prestataire. Les sociétés du groupe restent dans `societe`.

| Colonne | Rôle |
| --- | --- |
| nom | Nom |
| type_tiers | bailleur, prestataire, autre |
| reference | Référence externe |

### bail

Contrat d’occupation. Pas de facturation ni de quittancement.

| Colonne | Rôle |
| --- | --- |
| type_contrat | bail, convention, mise_a_disposition |
| reference | Référence |
| bailleur_societe_id | Société du groupe, ou vide |
| bailleur_tiers_id | Tiers, ou vide |
| preneur_societe_id | Société preneuse |
| site_id | Site principal |
| date_debut, date_fin | Période |
| date_preavis | Échéance de préavis |
| loyer | Facultatif, visible selon le rôle |
| statut | projet, actif, termine, archive |

### avenant_bail

Modification datée. Le bail d’origine n’est pas écrasé.

| Colonne | Rôle |
| --- | --- |
| bail_id | Bail |
| date_effet | Date |
| objet | Ce qui change |
| date_fin | Nouvelle fin, facultative |
| loyer | Nouveau loyer, facultatif |
| document_id | Pièce, facultative |

### bail_local

Locaux couverts par le bail.

| Colonne | Rôle |
| --- | --- |
| bail_id, local_id | Lien. Unique |

---

## 10. Exploitation entre deux campagnes

### signalement

Anomalie déclarée hors campagne. N’altère le bien qu’après acceptation (mouvement ou demande).

| Colonne | Rôle |
| --- | --- |
| bien_id | Bien, facultatif |
| local_id | Local |
| auteur_id | Déclarant |
| type_signalement | degradation, disparition, decouverte |
| description | Texte |
| statut | recu, accepte, refuse, renvoye_en_campagne |
| campagne_id | Renseigné si une campagne ouverte couvre déjà le bien |
| decide_par, decide_le | Instruction |

### demande_intervention

Suivi léger. La planification des techniciens et le stock de pièces restent hors de cette base.

| Colonne | Rôle |
| --- | --- |
| bien_id | Bien |
| signalement_id | Origine, facultative |
| description | Texte |
| statut | ouverte, prise_en_charge, soldee |
| reference_externe | Numéro dans l’outil de maintenance, facultatif |
| auteur_id | Auteur |

### contrat_maintenance

| Colonne | Rôle |
| --- | --- |
| tiers_id | Prestataire |
| reference | Référence |
| date_debut, date_fin | Période |
| statut | actif, termine |

### contrat_maintenance_bien

| Colonne | Rôle |
| --- | --- |
| contrat_maintenance_id, bien_id | Lien. Unique |

---

## 11. Imports, exports et finance

### import_fichier

Lot d’import du référentiel initial ou d’une reprise.

| Colonne | Rôle |
| --- | --- |
| type_import | societes, lieux, biens, references_comptables |
| nom_fichier | Nom |
| version_modele | Version du modèle de colonnes |
| auteur_id | Administrateur |
| statut | en_cours, termine, en_erreur |
| importe_le | Date |

### import_ligne

Une ligne du fichier, acceptée, acceptée avec réserve, ou rejetée. Rien n’est corrigé en silence.

| Colonne | Rôle |
| --- | --- |
| import_fichier_id | Lot |
| numero_ligne | Rang dans le fichier |
| statut | acceptee, reserve, rejetee |
| message | Motif |
| donnees | Contenu de la ligne |
| porteur_type, porteur_id | Objet créé ou mis à jour, facultatif |

### transmission_finance

Envoi groupé des décisions à traiter par la finance, après signature du PV.

| Colonne | Rôle |
| --- | --- |
| campagne_id | Campagne |
| emis_par | Utilisateur |
| emis_le | Date |
| statut | a_emettre, emis, partiellement_traite, traite |

### transmission_finance_ligne

Une décision transmise. Le retour finance ne réouvre pas le PV.

| Colonne | Rôle |
| --- | --- |
| transmission_finance_id | Envoi |
| decision_ecart_id | Décision |
| statut | transmise, acceptee, refusee |
| reference_comptable | Référence retenue par la finance |
| motif_retour | Motif, obligatoire si refus |
| traite_par | Identité ou compte du retour |
| traite_le | Date |

---

## 12. Contrôle

### echantillon

Tirage figé pour une campagne de contrôle.

| Colonne | Rôle |
| --- | --- |
| campagne_id | Campagne de contrôle |
| campagne_source_id | Campagne dont on tire |
| regle | Règle écrite (pourcentage, minimum, strates) |
| tire_par, tire_le | Auteur et date |

### echantillon_ligne

| Colonne | Rôle |
| --- | --- |
| echantillon_id | Tirage |
| bien_id | Bien retenu |
| strate | Site ou famille ayant servi au tirage |

Relancer un tirage crée un nouvel `echantillon`. Les lignes déjà figées dans `ligne_photo` ne sont pas réécrites.

---

## Index des 73 tables

| # | Table | Domaine |
| --- | --- | --- |
| 1 | societe | Gouvernance |
| 2 | utilisateur | Gouvernance |
| 3 | role | Gouvernance |
| 4 | habilitation | Gouvernance |
| 5 | delegation | Gouvernance |
| 6 | appareil | Gouvernance |
| 7 | journal_audit | Gouvernance |
| 8 | notification | Gouvernance |
| 9 | parametre_politique | Gouvernance |
| 10 | site | Lieux |
| 11 | site_societe | Lieux |
| 12 | batiment | Lieux |
| 13 | niveau | Lieux |
| 14 | type_local | Lieux |
| 15 | local | Lieux |
| 16 | zone_inventaire | Lieux |
| 17 | zone_inventaire_local | Lieux |
| 18 | service | Occupation |
| 19 | centre_cout | Occupation |
| 20 | occupation_local | Occupation |
| 21 | demande_espace | Occupation |
| 22 | famille_bien | Biens |
| 23 | sous_famille_bien | Biens |
| 24 | bien | Biens |
| 25 | mouvement | Biens |
| 26 | demande_mouvement | Biens |
| 27 | etiquette | Biens |
| 28 | campagne | Campagne |
| 29 | campagne_site | Campagne |
| 30 | campagne_regle | Campagne |
| 31 | perimetre_local | Campagne |
| 32 | perimetre_famille | Campagne |
| 33 | perimetre_statut_bien | Campagne |
| 34 | ligne_photo | Campagne |
| 35 | equipe | Campagne |
| 36 | equipe_membre | Campagne |
| 37 | mission | Campagne |
| 38 | mission_local | Campagne |
| 39 | mission_participant | Campagne |
| 40 | consigne_campagne | Campagne |
| 41 | controle_lancement | Campagne |
| 42 | avenant_campagne | Campagne |
| 43 | avenant_element | Campagne |
| 44 | suspension | Campagne |
| 45 | prolongation | Campagne |
| 46 | relance | Campagne |
| 47 | telechargement_mission | Campagne |
| 48 | constat | Terrain |
| 49 | bien_provisoire | Terrain |
| 50 | conflit_synchronisation | Terrain |
| 51 | conflit_constat | Terrain |
| 52 | ecart | Écarts |
| 53 | decision_ecart | Écarts |
| 54 | commentaire | Écarts |
| 55 | proces_verbal | Clôture |
| 56 | signature_pv | Clôture |
| 57 | reserve | Clôture |
| 58 | application_decision | Clôture |
| 59 | document | Documents |
| 60 | tiers | Documents |
| 61 | bail | Documents |
| 62 | avenant_bail | Documents |
| 63 | bail_local | Documents |
| 64 | signalement | Exploitation |
| 65 | demande_intervention | Exploitation |
| 66 | contrat_maintenance | Exploitation |
| 67 | contrat_maintenance_bien | Exploitation |
| 68 | import_fichier | Échanges |
| 69 | import_ligne | Échanges |
| 70 | transmission_finance | Échanges |
| 71 | transmission_finance_ligne | Échanges |
| 72 | echantillon | Contrôle |
| 73 | echantillon_ligne | Contrôle |

---

## Vues de lecture, pas des tables

Ces indicateurs se calculent. Les stocker à part créerait une seconde vérité.

| Vue | Calcul |
| --- | --- |
| Biens à fiabiliser | Biens en service sans local, sans détenteur, sans famille, ou unitaires étiquetables sans étiquette active, ou numéro de série en double |
| Avancement de mission | Lignes photo de la mission comparées aux constats non annulés |
| Couverture de campagne | Présents, déplacés, manquants, non couverts, excédents, sur les lignes photo finales |
| Fraîcheur | Biens en service dont `dernier_constat_le` dépasse le délai de `parametre_politique` |
| Taux d’étiquetage | Biens unitaires des familles étiquetables ayant une étiquette active |
| Taux d’occupation | Locaux occupables ayant une `occupation_local` en cours, sur la surface ou la capacité |
| Échéancier | `document.date_validite` et `bail.date_preavis` dans le délai paramétré |
| Écarts ouverts après clôture | Décisions en recherche ou transmissions finance non acceptées |

`dernier_constat_le` sur `bien` est un raccourci mis à jour à la synchro d’un constat valide. La source reste `constat`.

---

## Codes contrôlés

Ces valeurs sont des codes dans les colonnes, avec une liste fixe dans l’application. On les change par une évolution du logiciel, parce qu’un PV clos doit rester lisible avec les mêmes codes.

| Code | Valeurs |
| --- | --- |
| statut société, service | actif, inactif |
| statut lieu | en_service, travaux, vacant, condamne, cede, archive |
| nature de bien | unitaire, lot, immobilier |
| statut de bien | en_commande, recu, en_service, en_pret, en_reparation, en_stock, propose_sortie, sorti |
| état | bon, a_surveiller, degrade, hors_service |
| type de mouvement | affectation, transfert_local, changement_detenteur, pret, retour_pret, mise_reparation, retour_reparation, mise_stock, proposition_sortie, sortie, changement_societe, reactivation |
| statut d’étiquette | emis, actif, invalide |
| type de campagne | annuelle, tournante, ciblee, reprise, demenagement, controle |
| statut de campagne | brouillon, preparee, prete, lancee, en_cours, suspendue, en_cloture, close, archivee |
| mode de comptage | guide, scan |
| présence constatée | present_conforme, deplace, absent, inaccessible, trouve_hors_zone, trouve_non_repertorie |
| type d’écart | manquant, inaccessible, deplace, excedent, etat, identification, entite, quantite |
| type de décision | maj_localisation, creer_bien, proposer_sortie, rattacher_doublon, classer_sans_suite, mettre_en_recherche |
| statut de décision | proposee, visee, a_transmettre, acceptee_finance, refusee_finance, appliquee, sans_suite |
| fonction de signature | chef_campagne, sponsor, finance |

Les familles de biens, les types de locaux, les rôles et les paramètres de politique sont, eux, des tables : le métier les fait évoluer sans réécrire les campagnes closes.

---

## Ordre de création, aligné sur les lots

| Lot | Tables à avoir pour que le lot fonctionne |
| --- | --- |
| 1. Socle | societe, utilisateur, role, habilitation, delegation, journal_audit, parametre_politique, site, site_societe, batiment, niveau, type_local, local |
| 2. Biens | famille_bien, sous_famille_bien, bien, mouvement, etiquette (code, sans planche), import_fichier, import_ligne, service |
| 3. Campagne pilote | campagne, campagne_regle, perimetre_local, perimetre_famille, perimetre_statut_bien, ligne_photo, mission, mission_local, mission_participant, consigne_campagne, controle_lancement, constat, notification, proces_verbal, signature_pv, reserve, document (photos et export) |
| 4. Écarts | ecart, decision_ecart, commentaire, bien_provisoire, application_decision |
| 5. Terrain réel | appareil, telechargement_mission, conflit_synchronisation, conflit_constat, campagne_site, avenant_campagne, avenant_element, suspension, prolongation, zone_inventaire, zone_inventaire_local, equipe, equipe_membre |
| 6. Pilotage | relance, echantillon, echantillon_ligne. Les vues de fraîcheur et de couverture |
| 7. Complétude | centre_cout, occupation_local, demande_espace, demande_mouvement, tiers, bail, avenant_bail, bail_local, signalement, demande_intervention, contrat_maintenance, contrat_maintenance_bien, transmission_finance, transmission_finance_ligne |

`journal_audit` et `document` existent dès que les premiers actes et les premières photos existent. Les colonnes facultatives d’une table créée tôt (valeur, référence comptable, surface) peuvent rester vides jusqu’au lot qui les exploite.
