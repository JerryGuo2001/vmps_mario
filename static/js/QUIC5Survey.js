// QUIC-5.pdf, Self-Report (12+), November 2022.
window.startQUIC5Survey = createRatingSurvey({
  key: 'quic5',
  title: 'Questionnaire of Unpredictability in Childhood – Brief (QUIC-5)',
  instructions: [
    'This set of questions asks about your childhood experiences. When we say parents, we mean whoever in your life fills that role for you (e.g., biological parents, step-parents, grandparents, foster parents). This could be one person, or this could be multiple people.',
    'We are going to ask about your experiences from birth to age 18 (or your whole life, if you are less than 18 years old). These answers should be based on your own memories, not on things you later learned from your parents or others.',
    'Please answer these questions based on your typical or average experiences during childhood.'
  ],
  choices: [[1, 'Yes'], [0, 'No']],
  pages: [{ items: [
    'Before age 12, I had a bedtime routine (e.g., my parents tucked me in, my parents read me a book, I took a bath).',
    'At least one of my parents was unpredictable.',
    'One of my parents could go from calm to furious in an instant.',
    'My parents had a stable relationship with each other.',
    'In my house, things I needed were often misplaced so that I could not find them.'
  ] }],
  reverseItems: [1, 4],
  score: sum => ({ quic5_scored_total: sum([1, 2, 3, 4, 5]) })
});
