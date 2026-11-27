# Assets Pro — Schéma graphique de la base

Relations entre les 73 tables décrites dans `docs/modele-de-donnees-tables.md`.

Chaque dessin est un extrait. Une table peut revenir dans plusieurs vues lorsqu’elle fait le lien entre deux domaines. Le symbole collé à une table indique combien de ses lignes participent au lien.

| Symbole | Sens |
| --- | --- |
| `\|\|` | une et une seule |
| `\|o` | zéro ou une |
| `}o` | zéro, une ou plusieurs |

Les colonnes `auteur_id`, `cree_par` et `modifie_par` pointent vers `utilisateur`. Elles ne sont pas redessinées sur chaque table. Les liens dessinés vers `utilisateur` sont les rôles métier : responsable, détenteur, agent, sponsor, signataire.

Quatre tables se rattachent à des objets de nature variable, par `porteur_type` + `porteur_id` (ou l’équivalent). Ce lien est contrôlé par l’application. Il n’existe pas de clé étrangère vers chacune des tables cibles.

| Table | Objets qu’elle peut viser |
| --- | --- |
| document | société, site, bâtiment, niveau, local, bien, campagne, constat, écart, bien provisoire, bail, procès-verbal |
| commentaire | écart, décision, demande, signalement |
| journal_audit | toute table métier |
| avenant_element | local ou famille de bien |
| import_ligne | objet créé par la ligne importée |

`campagne_regle` recopie les clés de `parametre_politique` au lancement. Il n’y a pas de clé étrangère entre les deux : changer la politique ne réécrit pas la campagne.

---

## 1. Fil des tables pivots

Chaîne principale, sans les tables de liaison.

```mermaid
flowchart LR
    societe --> site --> batiment --> niveau --> local --> bien
    bien --> ligne_photo --> constat --> ecart --> decision_ecart
    decision_ecart --> application_decision --> mouvement
    mouvement --> bien
    campagne --> ligne_photo
    campagne --> mission --> constat
    campagne --> proces_verbal
```

---

## 2. Lieux et occupation

```mermaid
erDiagram
    societe ||--o{ site_societe : "societe du site"
    site ||--o{ site_societe : "site de la societe"
    site ||--o{ batiment : contient
    batiment ||--o{ niveau : contient
    niveau ||--o{ local : contient
    type_local ||--o{ local : classe
    site ||--o{ zone_inventaire : decoupe
    zone_inventaire ||--o{ zone_inventaire_local : regroupe
    local ||--o{ zone_inventaire_local : entre_dans
    utilisateur |o--o{ site : responsable
    societe ||--o{ service : contient
    societe ||--o{ centre_cout : porte
    local ||--o{ occupation_local : heberge
    service ||--o{ occupation_local : occupe
    centre_cout |o--o{ occupation_local : impute
    service ||--o{ demande_espace : demande
    site ||--o{ demande_espace : vise
    local |o--o{ demande_espace : propose
    utilisateur |o--o{ demande_espace : instruit
```

---

## 3. Biens, étiquettes et mouvements

Une étiquette vise un bien ou un local, pas les deux. Un bien immobilier renseigne `batiment_id`. Un bien rattaché renseigne `local_id` lorsqu’il est localisé.

```mermaid
erDiagram
    famille_bien ||--o{ sous_famille_bien : detaille
    famille_bien |o--o{ bien : classe
    sous_famille_bien |o--o{ bien : precise
    societe ||--o{ bien : possede
    local |o--o{ bien : localise
    batiment |o--o{ bien : est_cet_immeuble
    service |o--o{ bien : detient
    utilisateur |o--o{ bien : detenteur
    bien ||--o{ mouvement : historique
    local |o--o{ mouvement : origine
    local |o--o{ mouvement : destination
    service |o--o{ mouvement : detenteur_origine
    service |o--o{ mouvement : detenteur_destination
    societe |o--o{ mouvement : societe_origine
    societe |o--o{ mouvement : societe_destination
    campagne |o--o{ mouvement : pendant_campagne
    decision_ecart |o--o{ mouvement : issu_de
    demande_mouvement |o--o| mouvement : acceptee
    bien ||--o{ demande_mouvement : concerne
    utilisateur ||--o{ demande_mouvement : demandeur
    local |o--o{ demande_mouvement : destination
    bien |o--o{ etiquette : code_bien
    local |o--o{ etiquette : code_local
    etiquette |o--o| etiquette : remplace
```

---

## 4. Accès

`parametre_politique` n’a pas de clé étrangère. `habilitation` porte au plus une société, un site et une campagne : les trois bornent le droit.

```mermaid
erDiagram
    societe ||--o{ utilisateur : emploie
    utilisateur ||--o{ habilitation : recoit
    role ||--o{ habilitation : definit
    societe |o--o{ habilitation : borne_societe
    site |o--o{ habilitation : borne_site
    campagne |o--o{ habilitation : borne_campagne
    habilitation ||--o{ delegation : droit_delegue
    utilisateur ||--o{ delegation : titulaire
    utilisateur ||--o{ delegation : delegataire
    utilisateur ||--o{ appareil : utilise
    utilisateur ||--o{ notification : recoit
    utilisateur |o--o{ journal_audit : auteur
```

---

## 5. Campagne, périmètre et photo

```mermaid
erDiagram
    societe ||--o{ campagne : porte
    utilisateur ||--o{ campagne : sponsor
    campagne |o--o{ campagne : campagne_controlee
    campagne ||--o{ campagne_site : declinaison
    site ||--o{ campagne_site : concerne
    campagne ||--o{ campagne_regle : regles_figees
    campagne ||--o{ perimetre_local : couvre
    local ||--o{ perimetre_local : inclus_ou_exclu
    avenant_campagne |o--o{ perimetre_local : modifie
    campagne ||--o{ perimetre_famille : filtre
    famille_bien ||--o{ perimetre_famille : retenue
    campagne ||--o{ perimetre_statut_bien : filtre_statut
    campagne ||--o{ ligne_photo : attend
    bien ||--o{ ligne_photo : fige
    local |o--o{ ligne_photo : local_theorique
    famille_bien |o--o{ ligne_photo : famille_figee
    societe ||--o{ ligne_photo : proprietaire_fige
    service |o--o{ ligne_photo : detenteur_fige
    avenant_campagne |o--o{ ligne_photo : ajoute
```

---

## 6. Missions, équipes et pilotage

```mermaid
erDiagram
    campagne ||--o{ mission : decoupe
    equipe |o--o{ mission : origine
    zone_inventaire |o--o{ mission : origine
    site ||--o{ equipe : constitue
    utilisateur |o--o{ equipe : superviseur
    equipe ||--o{ equipe_membre : compose
    utilisateur ||--o{ equipe_membre : membre
    mission ||--o{ mission_local : couvre
    local ||--o{ mission_local : affecte
    mission ||--o{ mission_participant : confie
    utilisateur ||--o{ mission_participant : participe
    campagne ||--o{ consigne_campagne : publie
    site |o--o{ consigne_campagne : precise_pour
    campagne ||--o{ controle_lancement : feu_vert
    campagne_site |o--o{ controle_lancement : feu_vert_site
    utilisateur |o--o{ controle_lancement : valide
    campagne ||--o{ avenant_campagne : amende
    utilisateur ||--o{ avenant_campagne : auteur
    avenant_campagne ||--o{ avenant_element : touche
    campagne ||--o{ suspension : met_en_pause
    campagne_site |o--o{ suspension : pause_site
    utilisateur ||--o{ suspension : decide
    campagne ||--o{ prolongation : recule
    mission |o--o{ prolongation : recule_mission
    campagne_site |o--o{ prolongation : recule_site
    utilisateur ||--o{ prolongation : decide
    campagne ||--o{ relance : rappelle
    mission |o--o{ relance : cible
    utilisateur ||--o{ relance : destinataire
    mission ||--o{ telechargement_mission : emportee
    appareil ||--o{ telechargement_mission : stocke
    utilisateur ||--o{ telechargement_mission : agent
```

---

## 7. Constats et conflits

Un local inaccessible est un `constat` sans bien, avec une présence `inaccessible`.

```mermaid
erDiagram
    mission ||--o{ constat : recueille
    utilisateur ||--o{ constat : agent
    ligne_photo |o--o{ constat : compare_a
    bien |o--o{ constat : reconnu
    bien_provisoire |o--o{ constat : trouvaille
    local ||--o{ constat : local_vu
    appareil |o--o{ constat : saisi_sur
    constat |o--o{ constat : remplace
    campagne ||--o{ bien_provisoire : decouvert
    mission ||--o{ bien_provisoire : pendant
    local ||--o{ bien_provisoire : lieu
    utilisateur ||--o{ bien_provisoire : agent
    famille_bien |o--o{ bien_provisoire : famille_supposee
    bien |o--o| bien_provisoire : bien_cree
    campagne ||--o{ conflit_synchronisation : detecte
    ligne_photo |o--o{ conflit_synchronisation : bien_attendu
    bien_provisoire |o--o{ conflit_synchronisation : trouvaille
    utilisateur |o--o{ conflit_synchronisation : tranche
    conflit_synchronisation ||--o{ conflit_constat : oppose
    constat ||--o{ conflit_constat : en_lice
```

---

## 8. Écarts, décisions et clôture

```mermaid
erDiagram
    campagne ||--o{ ecart : revele
    constat ||--o| ecart : ouvre
    ligne_photo |o--o{ ecart : attendu
    bien |o--o{ ecart : concerne
    bien_provisoire |o--o{ ecart : trouvaille
    utilisateur |o--o{ ecart : qualifie
    ecart ||--o{ decision_ecart : tranche
    utilisateur ||--o{ decision_ecart : decide
    utilisateur |o--o{ decision_ecart : sponsor
    utilisateur |o--o{ decision_ecart : responsable_recherche
    bien |o--o{ decision_ecart : bien_cible
    decision_ecart ||--o| application_decision : reporte
    mouvement |o--o| application_decision : mouvement_cree
    bien |o--o| application_decision : bien_cree
    campagne ||--o{ proces_verbal : clot
    proces_verbal ||--o{ signature_pv : signe
    utilisateur ||--o{ signature_pv : signataire
    campagne ||--o{ reserve : reserve
    local |o--o{ reserve : local
    ecart |o--o{ reserve : ecart
    utilisateur ||--o{ reserve : responsable
```

`commentaire` se greffe sur l’écart, la décision, la demande ou le signalement sans clé étrangère dédiée.

---

## 9. Baux, exploitation et échanges

```mermaid
erDiagram
    tiers ||--o{ bail : bailleur_externe
    societe |o--o{ bail : bailleur_interne
    societe ||--o{ bail : preneur
    site ||--o{ bail : porte
    bail ||--o{ avenant_bail : modifie
    document |o--o| avenant_bail : piece
    bail ||--o{ bail_local : couvre
    local ||--o{ bail_local : est_couvert
    bien |o--o{ signalement : concerne
    local ||--o{ signalement : lieu
    utilisateur ||--o{ signalement : declare
    campagne |o--o{ signalement : deja_couvert
    utilisateur |o--o{ signalement : instruit
    bien ||--o{ demande_intervention : concerne
    signalement |o--o{ demande_intervention : origine
    utilisateur ||--o{ demande_intervention : auteur
    tiers ||--o{ contrat_maintenance : prestataire
    contrat_maintenance ||--o{ contrat_maintenance_bien : couvre
    bien ||--o{ contrat_maintenance_bien : sous_contrat
    utilisateur ||--o{ import_fichier : importe
    import_fichier ||--o{ import_ligne : detaille
    campagne ||--o{ transmission_finance : transmet
    utilisateur ||--o{ transmission_finance : emet
    transmission_finance ||--o{ transmission_finance_ligne : ligne
    decision_ecart ||--o{ transmission_finance_ligne : decision
    campagne ||--o{ echantillon : controle
    campagne ||--o{ echantillon : source
    utilisateur ||--o{ echantillon : tire
    echantillon ||--o{ echantillon_ligne : retient
    bien ||--o{ echantillon_ligne : bien
```

`document` n’a pas de trait vers chaque table porteuse : le rattachement est polymorphe. `echantillon` pointe deux fois vers `campagne` : `campagne_id` pour la campagne de contrôle, `campagne_source_id` pour la campagne dans laquelle les biens ont été tirés.
