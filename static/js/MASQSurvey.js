// MASQ-D30.pdf, pages 1–2. Item numbers run continuously across both tables.
(function () {
  const anhedonicDepression = [3, 6, 9, 11, 14, 16, 19, 22, 26, 29];
  const generalDistress = [1, 4, 7, 10, 12, 13, 17, 23, 25, 28];
  const anxiousArousal = [2, 5, 8, 15, 18, 20, 21, 24, 27, 30];

  window.startMASQSurvey = createRatingSurvey({
    key: 'masq',
    title: 'Mood and Anxiety Symptoms Questionnaire (MASQ-D30)',
    instructions: ['In the last 2 weeks have you felt…', 'Select one answer per row.'],
    choices: [[1, 'Not at all'], [2, 'A little bit'], [3, 'Moderately'], [4, 'Quite a bit'], [5, 'Extremely']],
    pages: [
      { items: [
        'Felt confused',
        'Startled easily',
        'Felt successful',
        'Felt worthless',
        'Felt nauseous',
        'Felt really happy',
        'Felt irritable',
        'Felt dizzy or light-headed'
      ] },
      { items: [
        'Felt optimistic',
        'Felt hopeless',
        'Felt like I was having lots of fun',
        'Blamed myself for lots of things',
        'Felt dissatisfied with everything',
        'Felt like I accomplished a lot of things',
        'Was trembling or shaking',
        'Felt like I had a lot to look forward to'
      ] },
      { items: [
        'Felt pessimistic about the future',
        'Had pain in my chest',
        'Felt really talkative',
        'Had hot or cold spells',
        'Was short of breath',
        "Felt really 'up' or lively",
        'Felt inferior to others',
        'Muscles were tense or sore'
      ] },
      { items: [
        'Had trouble making decisions',
        'Felt like I had a lot of energy',
        'Heart was racing or pounding',
        'Worried about a lot of things',
        'Felt really good about myself',
        'Had trouble swallowing'
      ] }
    ],
    reverseItems: anhedonicDepression,
    score: sum => ({
      masq_anhedonic_depression_sum: sum(anhedonicDepression),
      masq_general_distress_sum: sum(generalDistress),
      masq_anxious_arousal_sum: sum(anxiousArousal)
    })
  });
})();
