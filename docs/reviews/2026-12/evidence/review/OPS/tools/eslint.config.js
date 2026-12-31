const js=require('@eslint/js'),g=require('globals');
module.exports=[{...js.configs.recommended,files:['src/app.js'],languageOptions:{globals:g.browser,ecmaVersion:2024,sourceType:'module'},rules:{...js.configs.recommended.rules,complexity:['warn',20],'max-len':['warn',160],'max-statements-per-line':['warn',{max:2}]}}];
