import {
  Building2,
  CalendarDays,
  ClipboardList,
  ClipboardCheck,
  Coffee,
  Droplets,
  Home,
  Package,
  Users,
  Wrench,
  FileSpreadsheet,
  Lightbulb,
} from 'lucide-react'

export const navGroups = [
  { id: 'home', title: 'Accueil', isHeaderHidden: true },
  { id: 'residence', title: 'Résidence', isHeaderHidden: false },
  { id: 'operations', title: 'Opérations', isHeaderHidden: false },
  { id: 'follow', title: 'Suivi et comptes rendus', isHeaderHidden: false },
  { id: 'admin', title: 'Administration', isHeaderHidden: false },
] as const

export const sectionPages: Partial<
  Record<string, readonly { id: string; label: string; managerOnly?: boolean | undefined }[]>
> = {
  cleaning: [
    { id: '', label: 'Planning' },
    { id: 'fiches', label: 'Fiches', managerOnly: true },
  ],
  technical: [
    { id: '', label: 'Travaux' },
    { id: 'signalements', label: 'Signalements' },
    { id: 'fournisseurs', label: 'Fournisseurs' },
    { id: 'lieux', label: 'Lieux' },
  ],
}

export const sections = [
  {
    id: 'overview',
    group: 'home',
    label: 'Vue d’ensemble',
    icon: Home,
    description: 'Le quotidien de la résidence, au même endroit.',
    items: [
      ['Organiser les mouvements', 'Lots, préavis et états des lieux d’entrée et de sortie.'],
      ['Suivre les opérations', 'Ménage, équipements, interventions, stocks et relevés des communs.'],
      ['Rendre compte', 'Bilan hebdomadaire pour Excel et historique mensuel des prestations.'],
    ],
  },
  {
    id: 'lots',
    group: 'residence',
    label: 'Lots et mouvements',
    icon: Building2,
    description: 'Le lot conserve son histoire, même lorsque son occupant change.',
    items: [
      ['Lots', 'Identifier les appartements et consulter leur suivi.'],
      ['Entrées et sorties', 'Saisir un préavis et organiser les états des lieux.'],
      ['Équipement', 'Retrouver le standard de mobilier et les éléments manquants de chaque lot.'],
    ],
  },
  {
    id: 'calendar',
    group: 'residence',
    label: 'Calendrier',
    icon: CalendarDays,
    description: 'Les rendez-vous et mouvements de la résidence.',
    items: [
      ['États des lieux', 'Visualiser les rendez-vous d’entrée et de sortie.'],
      ['Rendez-vous techniques', 'Consulter les interventions planifiées.'],
      ['Jour et semaine', 'Distinguer les événements prévus, réalisés et annulés.'],
    ],
  },
  {
    id: 'cleaning',
    group: 'operations',
    label: 'Ménage',
    icon: ClipboardList,
    description: 'Un planning simple pour la personne chargée de l’entretien.',
    items: [
      ['Planning', 'Affecter les tâches du jour et de la semaine à un agent, puis à plusieurs si nécessaire.'],
      ['Checklist du lot', 'Constater la présence des accessoires et signaler les manquants.'],
      ['Réalisation', 'Cocher les tâches effectuées et retrouver leur historique.'],
    ],
  },
  {
    id: 'technical',
    group: 'operations',
    label: 'Technique',
    icon: Wrench,
    description: 'Des anomalies au suivi des interventions et des travaux.',
    items: [
      ['Signalements', 'Décrire un problème dans un lot ou dans les parties communes.'],
      ['Interventions', 'Enregistrer les rendez-vous techniques et ce qui a été réalisé.'],
      ['Travaux', 'Suivre les actions et les problèmes rencontrés.'],
    ],
  },
  {
    id: 'visits',
    group: 'operations',
    label: 'Visites techniques',
    icon: ClipboardCheck,
    description: 'Les tournées de contrôle de chaque bâtiment et leurs prochaines échéances.',
    items: [
      ['Visites', 'Planifier une visite puis constater chaque point par zone.'],
      ['Échéances', 'Retrouver la dernière visite et planifier la prochaine.'],
    ],
  },
  {
    id: 'stock',
    group: 'operations',
    label: 'Stocks',
    icon: Package,
    description: 'La réserve d’équipements et de consommables de la résidence.',
    items: [
      ['Articles', 'Couettes, tabourets, brosses à toilettes et toute référence créée librement.'],
      ['Mouvements', 'Tracer les entrées, les sorties et les inventaires.'],
      ['Besoins des lots', 'Rapprocher les manquants constatés des équipements à fournir.'],
    ],
  },
  {
    id: 'meters',
    group: 'follow',
    label: 'Relevés',
    icon: Droplets,
    description: 'Les actions mensuelles dans les parties communes.',
    items: [
      ['Compteurs', 'Identifier les compteurs d’eau, d’électricité et de gaz.'],
      ['Relevés mensuels', 'Saisir une valeur avec sa date de constat.'],
      ['Historique', 'Retrouver les relevés précédents sans confondre index et consommation.'],
    ],
  },
  {
    id: 'services',
    group: 'follow',
    label: 'Prestations',
    icon: Coffee,
    description: 'Le chiffre d’affaires des services proposés dans la résidence.',
    items: [
      ['Sources', 'Configurer café, snacks, laverie, impressions et autres prestations.'],
      ['Saisie mensuelle', 'Enregistrer le chiffre d’affaires de chaque source.'],
      ['Historique et export', 'Consulter les périodes précédentes et préparer un export pour Excel.'],
    ],
  },
  {
    id: 'reports',
    group: 'follow',
    label: 'Rapports',
    icon: FileSpreadsheet,
    description: 'Un bilan de la semaine prêt à reporter dans Excel.',
    items: [
      ['Période', 'Choisir la semaine concernée.'],
      ['Activité', 'Rassembler les mouvements, tâches, interventions et autres événements réalisés.'],
      ['Copie Excel', 'Copier des colonnes stables, avec des tabulations adaptées au collage.'],
    ],
  },
  {
    id: 'team',
    group: 'admin',
    label: 'Équipe',
    icon: Users,
    description: 'Les personnes qui interviennent dans la résidence.',
    items: [
      ['Comptes', 'Prévoir la connexion et les accès utilisateurs.'],
      ['Agent de ménage', 'Démarrer avec une personne tout en permettant d’en ajouter ensuite.'],
      ['Permissions', 'Préciser la visibilité et les actions autorisées avant la V1.'],
    ],
  },
  {
    id: 'ideas',
    group: 'feedback',
    label: 'Boîte à idées',
    icon: Lightbulb,
    description: 'Idées, demandes de fonctionnalités et bugs de l’application.',
    items: [
      ['Idée', 'Proposer une amélioration du quotidien.'],
      ['Fonctionnalité', 'Demander un nouvel usage dans l’application.'],
      ['Bug', 'Signaler un comportement inattendu.'],
    ],
  },
] as const
