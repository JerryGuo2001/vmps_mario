// DARS.pdf, pages 1–2. The favorites provide context and are never scored.
(function () {
  function domain(key, title, items) {
    return {
      title,
      items,
      addExamples(form) {
        const examples = document.createElement('div');
        examples.className = 'rating-examples';
        for (let i = 1; i <= 3; i++) {
          const label = document.createElement('label');
          label.textContent = 'Favorite ' + i + (i === 3 ? ' (optional)' : '');
          const input = document.createElement('input');
          input.type = 'text';
          input.name = `dars_${key}_example_${i}`;
          input.required = i < 3;
          input.pattern = '.*\\S.*';
          input.title = 'Please enter a favorite.';
          label.append(input);
          examples.append(label);
        }
        form.append(examples);
      }
    };
  }

  window.startDARSSurvey = createRatingSurvey({
    key: 'dars',
    title: 'Dimensional Anhedonia Rating Scale (DARS)',
    instructions: [
      'Write two or three favorites in this section. Think of those examples as you select one number per statement to show how you feel right now.'
    ],
    choices: [[0, '0 Not at all'], [1, '1 Slightly'], [2, '2 Moderately'], [3, '3 Mostly'], [4, '4 Very much']],
    pages: [
      domain('hobbies', 'Hobbies you mainly do on your own', [
        'I would enjoy these activities',
        'I would spend time doing these activities',
        'I want to do these activities',
        'These activities would interest me'
      ]),
      domain('food_and_drink', 'Foods or drinks', [
        'I would make an effort to get/make these foods/drinks',
        'I would enjoy these foods/drinks',
        'I want to have these foods/drinks',
        'I would eat as much of these foods as I could'
      ]),
      domain('social_activities', 'Social activities', [
        'Spending time doing these things would make me happy',
        'I would be interested in doing things that involve other people',
        'I would be the one to plan these activities',
        'I would actively participate in these social activities'
      ]),
      domain('sensory_experiences', 'Sensory experiences', [
        'I would actively seek out these experiences',
        'I get excited thinking about these experiences',
        'If I were to have these experiences, I would savour every moment',
        'I want to have these experiences',
        'I would make an effort to spend time having these experiences'
      ])
    ],
    score(sum) {
      const domains = {
        dars_hobbies_sum: sum([1, 2, 3, 4]),
        dars_food_and_drink_sum: sum([5, 6, 7, 8]),
        dars_social_activities_sum: sum([9, 10, 11, 12]),
        dars_sensory_experiences_sum: sum([13, 14, 15, 16, 17])
      };
      return {
        ...domains,
        dars_scored_total: Object.values(domains).reduce((a, b) => a + b, 0)
      };
    }
  });
})();
