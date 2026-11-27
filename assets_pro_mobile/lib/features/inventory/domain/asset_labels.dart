const conditionLabels = <String, String>{
  'NEUF': 'Neuf',
  'BON': 'Bon',
  'USAGE': 'Usagé',
  'DEFECTUEUX': 'Défectueux',
  'HORS_SERVICE': 'Hors service',
};

const statusLabels = <String, String>{
  'EN_STOCK': 'En stock',
  'EN_SERVICE': 'En service',
  'EN_MAINTENANCE': 'En maintenance',
  'CEDE': 'Cédé',
  'MIS_AU_REBUT': 'Mis au rebut',
  'PERDU': 'Perdu',
  'VOLE': 'Volé',
};

String labelOf(Map<String, String> labels, String code) => labels[code] ?? code;

bool needsReview(String condition) => condition == 'DEFECTUEUX' || condition == 'HORS_SERVICE';
