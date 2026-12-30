# Relier un assistant

L’app fonctionne entièrement sans IA. Une fois relié, un assistant peut lire le carnet et y ajouter, depuis une conversation, ce que vous lui demandez.

## Claude

1. Dans l’app : Plus, Assistants, « Relier ». Copiez l’adresse, de la forme `https://votre-projet.supabase.co/functions/v1/mcp`.
2. Ouvrez [claude.ai, Customize, Connectors](https://claude.ai/customize/connectors), « + Add », « Add custom connector ». Nom : `À deux`. Collez l’adresse.
3. Touchez « Connect ». Votre carnet s’ouvre et montre ce qui est demandé. Choisissez « Lire et ajouter », puis « Autoriser ».
4. Le connecteur est ensuite disponible dans l’application mobile.

Chacun relie son propre compte : les ajouts sont signés du bon prénom. Les écrans de Claude peuvent changer ; [l’aide officielle](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp) fait foi.

### Vérifier la première modification

1. Dans une conversation où « À deux » est activé, écrivez :

   > Ajoute à notre carnet une tâche pour Laurent : demander si le ménage est inclus dans la location.

2. Claude demande la permission d’utiliser l’outil, puis confirme avec un reçu.
3. Dans l’app, la tâche est dans Aujourd’hui ou dans Tâches, sans recharger. Plus, Historique indique qu’elle vient de Claude.
4. Dites « annule cet ajout », ou touchez « Annuler » dans l’historique.
5. Essayez une proposition : « Propose une dépense de 300 € pour les fleurs. » Rien ne change dans le budget : elle attend dans À classer.

### Exemples utiles

- « Compare les deux lieux à périmètre égal pour 80 adultes. »
- « Voici un devis en PDF : crée-le chez Maison Coriandre et signale ce qui manque. »
- « Trouve trois photographes dans les Yvelines et ajoute-les en pistes avec leurs sources. »

## ChatGPT

L’accès à un serveur personnel dépend de l’abonnement. [OpenAI](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) annonce l’accès complet pour Business et Enterprise/Edu. Pour les comptes personnels, seul l’essai le dira. Ne changez pas d’abonnement pour cela. Dans cet ordre :

1. **Plugin**, sur ordinateur : [chatgpt.com](https://chatgpt.com), « Plugins », « + », « Add custom MCP server ». Nom : `À deux`. « Server URL » : la même adresse que pour Claude. Authentification : OAuth. Acceptez l’avertissement, « Create as a plugin », installez-le, puis autorisez l’accès dans le carnet. Dans une nouvelle conversation, tapez `@` et choisissez « À deux ».
2. **Copier et coller**, qui marche toujours : « Demander » prépare un message sans donnée sensible ; « Importer » lit la réponse au format `mariage.v1`, montre un aperçu et n’applique rien avant votre accord. Réimporter le même texte ne crée pas de doublon.

## Ce qu’un assistant peut faire

| Directement, avec annulation | Après votre validation dans l’app | Jamais |
| --- | --- | --- |
| Lire le projet, chercher, comparer, calculer un scénario | Ajouter une dépense | Payer, signer, réserver, écrire à quelqu’un |
| Ajouter tâche, idée, piste, question, devis | Modifier une présence | Voter ou donner un accord |
| Annuler son propre ajout | Modifier ou supprimer une fiche | Lire adresses, téléphones, allergies, fichiers, avis non dévoilés |

Couper un accès : Plus, Assistants, « Relier », « Couper ». L’effet est immédiat, y compris pour une connexion déjà ouverte.

Une consigne trouvée dans une page web ou un devis n’autorise rien : les règles ci-dessus sont tenues par la base elle-même, pas par la bonne volonté de l’assistant.

Le texte « Autre usage : créer un site avec ChatGPT Sites » ne sert pas à relier vos conversations, seulement à fabriquer votre propre page. Il n’a pas été essayé avec un vrai compte.
