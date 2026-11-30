// Every article in content/news/ becomes /news/<file-name>/ with the article layout.
module.exports = {
  layout: "article.njk",
  permalink: (data) => `/news/${data.page.fileSlug}/`,
};
